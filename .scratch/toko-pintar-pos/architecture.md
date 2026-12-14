# Architecture: toko-pintar-pos

**Status:** ready-for-tickets
**Source:** `.scratch/toko-pintar-pos/spec.md` (100 stories + settled `## Comments` table), `.scratch/toko-pintar-pos/discovery.md`
**ADRs:** [0001](../../docs/adr/0001-raw-sql-neon-http-non-interactive-transactions.md), [0002](../../docs/adr/0002-pin-session-auth-single-operator.md), [0003](../../docs/adr/0003-ledger-canonical-stock.md), [0004](../../docs/adr/0004-recorded-not-processed-payments.md)

This doc owns the *how*. The spec owns *what* and *why*; it is not restated here.
Where this doc diverges from the spec or its comment table, the divergence is
marked **DEVIATION** with the reason. Nothing else is re-litigated.

Stage 3 (`design.md`) has not run. Route paths below are the architectural
commitment (action contracts and `revalidatePath` targets depend on them);
`/ux-design` may change layout and copy, not these paths.

---

## 1. Module map

Twelve domain modules under `src/lib/` (plus `db`, `validate` and the shared pure
modules — thirteen files in total) and a thin action layer under
`src/app/actions/`.
Rule: **actions parse and authorize, modules write.** No module imports another
module's SQL; a module that needs a cross-entity write emits that SQL inside its
own batch (documented per module). One entry-point file per module, no barrel
files, no `index.ts` re-exports.

```
src/
  proxy.ts                    # optimistic redirect only (see §5)
  lib/
    db.ts        auth.ts       settings.ts   validate.ts
    money.ts     date.ts       sales.ts      stock.ts
    kas.ts       kasbon.ts     products.ts   pelanggan.ts
    reports.ts
  app/
    setup/page.tsx                    # first run only
    (auth)/login/page.tsx
    (app)/layout.tsx                  # requireSession() — the real gate
    (app)/page.tsx                    # dashboard
    (app)/kasir/page.tsx
    (app)/produk/page.tsx  (app)/produk/[id]/page.tsx
    (app)/stok/page.tsx    (app)/stok/opname/page.tsx  (app)/stok/kulakan/page.tsx
    (app)/transaksi/page.tsx  (app)/transaksi/[id]/page.tsx
    (app)/kas/page.tsx
    (app)/kasbon/page.tsx  (app)/kasbon/[id]/page.tsx  (app)/pelanggan/page.tsx
    (app)/laporan/page.tsx
    (app)/pengaturan/page.tsx
    (app)/struk/[id]/page.tsx         # 80mm print view, also the reprint target
    actions/{auth,setup,products,stock,sales,kas,kasbon,pelanggan,settings}.ts
db/
  schema.sql   seed.sql   setup.mjs
```

No route handlers. Reads are Server Components keyed on `searchParams` (a filter
change is a navigation, not an API call); writes are Server Actions. The receipt
is a page, not a PDF route. `/api/*` does not exist.

### `lib/db.ts` — client and non-interactive batch

```ts
export const sql: NeonQueryFunction<false, false>       // neon(DATABASE_URL), module-scope singleton
export async function runBatch(
  queries: NeonQueryInTransaction[],
  opts?: { readOnly?: boolean; isolation?: 'ReadCommitted' | 'RepeatableRead' | 'Serializable' },
): Promise<QueryRows<false>[]>                          // sql.transaction(...) + 1 retry on 40001/40P01
export async function readBatch(queries: NeonQueryInTransaction[]): Promise<QueryRows<false>[]>
                                                        // runBatch(q, { readOnly: true }) — one snapshot
export function dbError(e: unknown, code: string, constraint?: string): boolean
export class AppError extends Error { code: ErrorCode; fields?: Record<string, string> }
```

Owns: the `neon()` instance, `DATABASE_URL`/`AUTH_SECRET` presence check at module
load (throws → app refuses to boot), error translation from PG SQLSTATE to
`AppError`, the serialization-failure retry. Never touches: business rules, SQL
text for entities (each module holds its own statements), HTTP concerns.

`sql.transaction` is the only transaction primitive (ADR 0001). `BEGIN`/`COMMIT`
strings do not exist anywhere in the codebase. Statements in a batch run
sequentially in one Postgres transaction and **cannot see each other's results in
JS** — that constraint shapes every flow in §4.

### `lib/auth.ts` — PIN crypto, session cookie, throttle

```ts
export const SESSION_COOKIE = 'tp_session'
export async function hashPin(pin: string): Promise<string>          // scrypt$N$r$p$salt$hash
export async function verifyPin(pin: string, hash: string): Promise<boolean>   // timingSafeEqual
export async function getSession(): Promise<Session | null>          // HMAC verify + exp check
export async function requireSession(): Promise<Session>             // redirect('/login') when null
export async function startSession(actor: string): Promise<void>     // set cookie, 12h
export async function endSession(): Promise<void>                    // delete cookie
export function throttleKey(req: { headers: Headers }): string        // first x-forwarded-for hop
export function throttleCheck(key: string): { ok: true } | { ok: false; retryAfterSec: number }
export function throttleFail(key: string): void
export function throttleClear(key: string): void
```

Owns: `scrypt` parameters, PIN shape validation (4–6 digits), HMAC-SHA256
sign/verify over `base64url({v:1,iat,exp,actor})`, cookie flags, the in-memory
`Map<string, {count, windowStart}>` throttle (5 failures / 5 minutes). Never
touches: the `app_settings` row (that is `settings.ts`), DB at all.

### `lib/settings.ts` — the single shop row

```ts
export const getSettings: () => Promise<Settings>            // React cache() — one read per request
export async function needsSetup(): Promise<boolean>
export async function setupShop(i: { namaToko: string; pinHash: string; kasirNama: string }): Promise<void>
export async function saveSettings(i: SettingsInput): Promise<Settings>
export async function updatePinHash(hash: string): Promise<void>
```

Owns: `app_settings` read/write, the "row exists ⇒ setup is closed" rule
(`INSERT … SELECT … WHERE NOT EXISTS`), `cache()`-scoped memoization keyed by
request. Never touches: PIN verification, cookie handling, any other table.

### `lib/money.ts` — pure rupiah

```ts
export const RUPIAH_MAKS = 2_000_000_000
export function formatRupiah(n: number | string | bigint | null): string   // "Rp 12.500"
export function parseRupiah(input: unknown): number | null                 // "12.500" | "Rp 12.500" | 12500 → 12500
export function formatQty(qty: number, satuan?: string): string            // "3 pcs"
```

Owns: dot-thousands formatting, tolerant parsing of owner-typed amounts, the
integer ceiling constant. Never touches: DB, React, rounding of tax (that lives
in `sales.ts`, where the rule is stated once).

### `lib/date.ts` — business day

```ts
export const TZ = 'Asia/Jakarta'
export function businessDate(at?: Date): string        // '2026-12-14' via Intl en-CA + TZ
export function dateCompact(tanggal: string): string   // '20261214'
export function addDays(tanggal: string, n: number): string
export function monthRange(tanggal: string): { from: string; to: string }
export function formatTanggal(tanggal: string, style?: 'ringkas' | 'panjang'): string
```

Owns: the single place a timezone is applied on the way in. Never touches: SQL
(`tanggal` columns are written from `businessDate()`), rendering of clock times.

### `lib/sales.ts` — checkout, void, sale reads

```ts
export interface SaleTotalsInput { subtotal: number; diskonTipe: 'nominal' | 'persen'; diskonInput: number; ppnAktif: boolean; ppnPersen: number }
export interface SaleTotals { subtotal: number; diskon: number; ppnNominal: number; total: number }
export function computeSaleTotals(i: SaleTotalsInput): SaleTotals      // pure seam, clamp: true
export function computeKembalian(total: number, dibayar: number): number
export async function createSale(i: CreateSaleInput): Promise<{ sale: SaleRow; lines: SaleLineRow[] }>
export async function voidSale(i: { saleId: string; alasan: string; actor: string }): Promise<SaleRow>
export async function listSales(f: SaleFilter): Promise<{ rows: SaleListRow[]; total: number }>
export async function getSaleDetail(id: string): Promise<SaleDetail | null>
export async function getReceipt(id: string): Promise<Receipt | null>
```

Owns: sale totals arithmetic (pure), `no_struk` allocation, `sales`/`sale_lines`
writes, and — inside its own batch — the stock `keluar`/`masuk` movements, the
kas entry for a sale or void, and the `kasbons` row a Kasbon sale creates. Never
touches: `products` fields other than `stok`/`updated_at`, `app_settings` writes,
kas categories invented at the call site (the set is fixed here), any HTTP or
React concern.

### `lib/stock.ts` — movements, guard, opname, kulakan

```ts
export async function adjustStock(i: { produkId: string; counted: number; keterangan: string; actor: string }): Promise<{ delta: number }>
export async function createKulakan(i: KulakanInput): Promise<{ kulakanId: string; total: number }>
export async function listMovements(f: { produkId?: string; from?: string; to?: string; limit: number; offset: number }): Promise<{ rows: MovementRow[]; total: number }>
export async function listLowStock(limit: number): Promise<ProductRow[]>
export async function reconciliation(): Promise<{ produkId: string; nama: string; stokCache: number; stokLedger: number; selisih: number }[]>
```

Owns: the guarded `UPDATE products … WHERE stok >= qty RETURNING stok` idiom, the
`koreksi` and `masuk` movements, `products.harga_modal` refresh on kulakan, the
one kas `keluar` a kulakan posts. Never touches: sale lines, `sales`, kasbon.

### `lib/kas.ts` — the cash book

```ts
export async function addEntry(i: { arah: 'masuk' | 'keluar'; kategori: string; nominal: number; keterangan: string; idempotencyKey: string }): Promise<KasEntryRow>
export async function balance(at?: { tanggal: string }): Promise<string>      // bigint as string
export async function listEntries(f: KasFilter): Promise<{ rows: KasRow[]; total: number; saldoAwal: string }>
export async function summary(from: string, to: string): Promise<{ masuk: string; keluar: string; net: string }>
export async function closeDay(i: { tanggal: string; saldoFisik: number; catatan?: string }): Promise<KasClosureRow>
```

Owns: manual entries, the derived running balance (window function, never a
stored balance), the daily close insert. Never touches: entries created by sales,
voids, kulakan, kasbon payments (those belong to the module that caused them).

### `lib/kasbon.ts` — debts

```ts
export async function createKasbon(i: { pelangganId: string; nominal: number; keterangan?: string; jatuhTempo?: string }): Promise<KasbonRow>
export async function payKasbon(i: { kasbonId: string; nominal: number; idempotencyKey: string }): Promise<{ kasbon: KasbonRow; payment: KasbonPaymentRow }>
export async function writeOffKasbon(i: { kasbonId: string; alasan: string }): Promise<KasbonRow>
export async function listOutstanding(): Promise<OutstandingRow[]>            // per pelanggan, oldest first
export async function getKasbon(id: string): Promise<KasbonDetail | null>
```

Owns: manual kasbon creation (no kas entry — no money moved), payments (one kas
`masuk` + one `kasbon_payments` row + `sisa` decrement, atomically), write-off
(`status='dihapuskan'`, no kas entry), outstanding aggregation. Never touches:
sales, `sale_id` (only `createSale` sets it).

### `lib/products.ts` — catalog

```ts
export async function listProducts(f: ProductFilter): Promise<{ rows: ProductListRow[]; total: number }>
export async function getProduct(id: string): Promise<ProductDetail | null>
export async function saveProduct(i: SaveProductInput): Promise<ProductRow>   // insert with stokAwal → 'awal' movement
export async function archiveProduct(id: string): Promise<void>
export async function listCategories(): Promise<CategoryRow[]>
export async function saveCategory(i: { id?: string; nama: string; urutan?: number }): Promise<CategoryRow>
export async function deleteCategory(id: string): Promise<void>               // rejects when non-empty
export async function reorderCategories(ids: string[]): Promise<void>
```

Owns: product/category CRUD, SKU normalization (trim + uppercase, so the unique
index is effectively case-insensitive), archive-not-delete. Never touches:
`stok` outside the `awal` movement on create, stock movements generally, prices
already frozen on `sale_lines`.

### `lib/pelanggan.ts` — customers

```ts
export async function listPelanggan(q?: string): Promise<PelangganRow[]>
export async function savePelanggan(i: { id?: string; nama: string; telepon?: string; catatan?: string }): Promise<PelangganRow>
```

Owns: the customer directory. Never touches: kasbons (reads only via `kasbon.ts`).

### `lib/reports.ts` — read-only aggregates

```ts
export async function dashboard(): Promise<Dashboard>
export async function laporan(f: { from: string; to: string; groupBy: 'hari' | 'minggu' | 'bulan' }): Promise<Laporan>
export async function nilaiStok(): Promise<{ modal: string; jual: string }>
```

Owns: every read-only aggregate, `status='selesai'` filtering, `::bigint` casts on
sums. Never touches: any write, any page-specific view model shaping beyond the
named return types.

### `lib/validate.ts` — manual validation primitives

```ts
export type Parsed<T> = { ok: true; value: T } | { ok: false; fields: Record<string, string> }
export function text(v: unknown, opts: { field: string; max: number; min?: number }): Parsed<string>
export function int(v: unknown, opts: { field: string; min: number; max?: number }): Parsed<number>
export function oneOf<T extends string>(v: unknown, allowed: readonly T[], field: string): Parsed<T>
export function uuid(v: unknown, field: string): Parsed<string>
export function tanggal(v: unknown, field: string): Parsed<string>          // YYYY-MM-DD, real date
export function pin(v: unknown, field: string): Parsed<string>              // 4–6 digits
```

Owns: the hand-written validation posture (no schema library). Never touches:
authorization, DB, error codes for business rules (those are per action).

### `app/actions/*` — thin

Each exported function: `'use server'`, `requireSession()` (except `login`,
`setupShop`), parse args with `lib/validate`, call one module function, call
`revalidatePath` for the listed targets, return `ActionResult<T>`. No SQL, no
business rule beyond shape checks, ≤ 40 lines each.

---

## 2. Data design

One idempotent `db/schema.sql`, executed by `npm run db:setup` (`node db/setup.mjs`,
which reads `.env.local`, runs `schema.sql` then optionally `seed.sql`). No
migration framework, no version table: every statement is `create … if not
exists` / `create or replace` / `alter … add column if not exists`. Postgres 18.

**12 tables + 1 view.** Naming: entity tables keep the spec's names; Indonesian
domain nouns stay Indonesian, infrastructure nouns stay English. `pelanggan`
stays singular — it is a mass noun in Indonesian and a plural `pelanggans` is
wrong; the English tables are plural. No `shop_id`/`toko_id` anywhere (ADR 0002).

### Conventions applied

| Rule | Where it shows |
| --- | --- |
| `text` PKs, UUID v4 | `id text primary key`, from `crypto.randomUUID()` in Node for rows the request names; from `gen_random_uuid()` inside a set-based `INSERT … SELECT` whose row count is only known in SQL (void movements, kulakan movements). Same v4 algorithm, no behavioural difference. |
| Money | `integer` rupiah, never float, never `numeric`. Single-value ceiling Rp 2.147.483.647; `lib/money.RUPIAH_MAKS = 2_000_000_000` is the validation ceiling so a bad paste fails with a message, not SQLSTATE 22003. |
| `bigint` only where a column aggregates beyond 2.1B | `kas_closures.saldo_tercatat / saldo_fisik / selisih` — a cumulative cash balance is the one value that plausibly passes 2.1B (Rp 3 jt/day net over 2 years). Every summed read is `::bigint`, serialized as a string. |
| Time | `created_at timestamptz not null default now()`; every day-bucketed row also carries `tanggal date`, written from `lib/date.businessDate()` (Asia/Jakarta). Reports group by `tanggal`, never by casting a timestamptz. |
| Text defaults | `not null default ''` for every free-text column (no nullable strings except where absence is semantically different: `void_alasan`, `pelanggan_id`, `sale_id`). |
| Archive | `products.arsip boolean not null default false`; nothing is hard-deleted except an empty category. |

### `db/schema.sql`

```sql
-- toko-pintar · idempotent schema. `npm run db:setup` runs this file.
-- gen_random_uuid() is built into Postgres 13+; no extension needed.

-- Guard helper: the only way a batch rejects itself mid-flight (see §4).
create or replace function tp_assert(cond boolean, kode text)
returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then
    raise exception 'app:%', kode using errcode = 'P0001';
  end if;
end $$;

create table if not exists app_settings (
  id                 text primary key check (id = 'toko'),
  nama_toko          text not null check (length(trim(nama_toko)) between 1 and 80),
  alamat             text not null default '',
  telepon            text not null default '',
  kasir_nama         text not null default 'pemilik' check (length(trim(kasir_nama)) between 1 and 40),
  pin_hash           text not null,
  ppn_aktif          boolean not null default false,
  ppn_persen         integer not null default 0 check (ppn_persen between 0 and 100),
  struk_footer       text not null default '',
  struk_lebar        text not null default '80' check (struk_lebar in ('58','80')),
  izinkan_stok_minus boolean not null default false,
  zona_waktu         text not null default 'Asia/Jakarta',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (not ppn_aktif or ppn_persen > 0)
);

create table if not exists categories (
  id         text primary key,
  nama       text not null check (length(trim(nama)) between 1 and 40),
  urutan     integer not null default 0,
  created_at timestamptz not null default now(),
  constraint categories_nama_key unique (nama)
);

create table if not exists products (
  id           text primary key,
  sku          text not null,                                  -- stored trimmed + uppercase
  nama         text not null check (length(trim(nama)) between 1 and 80),
  kategori_id  text references categories(id) on delete set null,
  satuan       text not null default 'pcs',
  harga_jual   integer not null check (harga_jual between 0 and 2000000000),
  harga_modal  integer not null default 0 check (harga_modal between 0 and 2000000000),
  stok         integer not null default 0,                     -- denormalized cache (ADR 0003)
  stok_minimum integer not null default 0 check (stok_minimum >= 0),
  arsip        boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint products_sku_key unique (sku)
);
create index if not exists products_arsip_kategori_idx on products (arsip, kategori_id);
create index if not exists products_nama_idx on products (lower(nama));

create table if not exists pelanggan (
  id         text primary key,
  nama       text not null check (length(trim(nama)) between 1 and 80),
  telepon    text not null default '',
  catatan    text not null default '',
  arsip      boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists pelanggan_nama_idx on pelanggan (lower(nama));
create index if not exists pelanggan_arsip_nama_idx on pelanggan (arsip, lower(nama));

create table if not exists sales (
  id              text primary key,
  no_struk        text not null,
  idempotency_key text not null,
  tanggal         date not null,
  created_at      timestamptz not null default now(),
  jumlah_item     integer not null,                            -- Σ qty, snapshot, kills a join on every list row
  subtotal        integer not null check (subtotal >= 0),
  diskon_tipe     text not null default 'nominal' check (diskon_tipe in ('nominal','persen')),
  diskon_input    integer not null default 0 check (diskon_input >= 0),   -- what the kasir typed (rupiah or %)
  diskon          integer not null default 0 check (diskon >= 0),         -- rupiah actually applied
  ppn_persen      integer not null default 0 check (ppn_persen between 0 and 100),
  ppn_nominal     integer not null default 0 check (ppn_nominal >= 0),
  total           integer not null check (total >= 0),
  metode          text not null check (metode in ('tunai','qris','transfer','debit','kasbon')),
  dibayar         integer not null default 0 check (dibayar >= 0),
  kembalian       integer not null default 0 check (kembalian >= 0),
  pelanggan_id    text references pelanggan(id),
  kasir           text not null,
  catatan         text not null default '',
  status          text not null default 'selesai' check (status in ('selesai','void')),
  void_alasan     text,
  void_at         timestamptz,
  constraint sales_no_struk_key unique (no_struk),
  constraint sales_idempotency_key_key unique (idempotency_key),
  constraint sales_total_check check (total = subtotal - diskon + ppn_nominal),
  constraint sales_diskon_check check (diskon <= subtotal),
  constraint sales_dibayar_check check (dibayar <= total or metode = 'tunai'),
  constraint sales_kembalian_check check (kembalian >= 0
    and kembalian = case when metode = 'tunai' then dibayar - total else 0 end),
  constraint sales_kasbon_pelanggan_check check (metode <> 'kasbon' or pelanggan_id is not null),
  constraint sales_jumlah_item_check check (jumlah_item > 0),   -- every sale has at least one live line
  constraint sales_void_check check ((status = 'void') = (void_at is not null))
);
create index if not exists sales_tanggal_status_idx on sales (tanggal, status);
create index if not exists sales_created_idx on sales (created_at desc);
create index if not exists sales_pelanggan_idx on sales (pelanggan_id) where pelanggan_id is not null;

create table if not exists sale_lines (
  id          text primary key,
  sale_id     text not null references sales(id) on delete cascade,
  produk_id   text not null references products(id),
  nama_produk text not null,
  sku         text not null,
  qty         integer not null check (qty > 0),
  harga_jual  integer not null check (harga_jual >= 0),
  harga_modal integer not null check (harga_modal >= 0),       -- frozen HPP
  subtotal    integer not null,
  check (subtotal = harga_jual * qty)
);
create index if not exists sale_lines_sale_idx on sale_lines (sale_id);
create index if not exists sale_lines_produk_idx on sale_lines (produk_id);

create table if not exists stock_movements (
  id                 text primary key,
  produk_id          text not null references products(id),
  jenis              text not null check (jenis in ('masuk','keluar','koreksi')),
  qty_delta          integer not null check (qty_delta <> 0),
  stok_setelah       integer not null,
  harga_modal_satuan integer check (harga_modal_satuan is null or harga_modal_satuan >= 0),
  ref_type           text not null check (ref_type in ('penjualan','kulakan','opname','void','awal')),
  ref_id             text,
  keterangan         text not null default '',
  created_at         timestamptz not null default now(),
  check ((jenis = 'masuk' and qty_delta > 0)
      or (jenis = 'keluar' and qty_delta < 0)
      or jenis = 'koreksi')
);
create index if not exists stock_movements_produk_created_idx on stock_movements (produk_id, created_at desc);
create index if not exists stock_movements_ref_idx on stock_movements (ref_type, ref_id);
-- One void movement per product per sale: a double void cannot double-restore stock.
create unique index if not exists stock_movements_void_once_idx
  on stock_movements (ref_id, produk_id) where ref_type = 'void';

create table if not exists kas_entries (
  id              text primary key,
  tanggal         date not null,
  created_at      timestamptz not null default now(),
  arah            text not null check (arah in ('masuk','keluar')),
  kategori        text not null check (length(trim(kategori)) between 1 and 40),
  nominal         integer not null check (nominal > 0 and nominal <= 2000000000),
  ref_type        text not null check (ref_type in ('penjualan','kulakan','kasbon_pelunasan','void','manual')),
  ref_id          text,
  keterangan      text not null default '',
  idempotency_key text,                                        -- manual entries and the kulakan's kas row
  constraint kas_entries_idempotency_key_key unique (idempotency_key)
);
create index if not exists kas_entries_tanggal_idx on kas_entries (tanggal, arah);
create index if not exists kas_entries_created_idx on kas_entries (created_at);
create index if not exists kas_entries_ref_idx on kas_entries (ref_type, ref_id);

create table if not exists kasbons (
  id            text primary key,
  pelanggan_id  text not null references pelanggan(id),
  sale_id       text references sales(id),
  nominal_awal  integer not null check (nominal_awal > 0),
  sisa          integer not null check (sisa >= 0 and sisa <= nominal_awal),
  status        text not null default 'aktif' check (status in ('aktif','lunas','dihapuskan','batal')),
  jatuh_tempo   date,
  keterangan    text not null default '',
  created_at    timestamptz not null default now(),
  check (status <> 'lunas' or sisa = 0)
);
create index if not exists kasbons_pelanggan_status_idx on kasbons (pelanggan_id, status);
create unique index if not exists kasbons_sale_once_idx on kasbons (sale_id) where sale_id is not null;

create table if not exists kasbon_payments (
  id              text primary key,
  kasbon_id       text not null references kasbons(id),
  nominal         integer not null check (nominal > 0),
  tanggal         date not null,
  kas_entry_id    text not null references kas_entries(id),
  keterangan      text not null default '',
  idempotency_key text not null,
  created_at      timestamptz not null default now(),
  constraint kasbon_payments_idempotency_key_key unique (idempotency_key)
);
create index if not exists kasbon_payments_kasbon_idx on kasbon_payments (kasbon_id, created_at desc);

create table if not exists kas_closures (
  id             text primary key,
  tanggal        date not null,
  saldo_tercatat bigint not null,
  saldo_fisik    bigint not null check (saldo_fisik >= 0),
  selisih        bigint not null,
  catatan        text not null default '',
  created_at     timestamptz not null default now(),
  constraint kas_closures_tanggal_key unique (tanggal),
  check (selisih = saldo_fisik - saldo_tercatat)
);

create table if not exists doc_counters (
  kunci text primary key,                                      -- 'struk:2026-12-14'
  nilai integer not null check (nilai >= 0)
);

-- Reconciliation: the cache must always equal the ledger (ADR 0003).
create or replace view v_stok_rekonsiliasi as
select p.id            as produk_id,
       p.nama,
       p.arsip,
       p.stok          as stok_cache,
       coalesce(sum(m.qty_delta), 0)::integer as stok_ledger,
       p.stok - coalesce(sum(m.qty_delta), 0)::integer as selisih
from products p
left join stock_movements m on m.produk_id = p.id
group by p.id, p.nama, p.arsip, p.stok;
```

### Entity names, resolved

Spec abridged-table names are final except for these, all stated so `GLOSSARY.md`
keeps matching:

| Change | Why |
| --- | --- |
| `no_struk` format is **`TP-YYYYMMDD-NNNN`** (spec's sale-flow step said `INV-`). | Task constraint; `TP` = Toko Pintar. Counter key stays `struk:<YYYY-MM-DD>`. |
| `kas_entries.ref_type` drops `'kasbon'`. Set is `penjualan, kulakan, kasbon_pelunasan, void, manual`. | A manual kasbon moves no money, so it posts no kas row; only a payment does. |
| `kasbons.status` gains **`batal`** (sale voided while the kasbon was unpaid). | Distinguishes "never owed" from "written off as uncollectible" without deleting the row. |
| `sales` gains `diskon_tipe`, `diskon_input`, `jumlah_item`; `app_settings` gains `kasir_nama`. | Settled comment table (discount type for display; one operator label) and the item count the Transaksi list shows. |
| `stock_movements.ref_type` keeps `'awal'` for the opening count on product create. | Story 43. |
| No `purchases`/kulakan header table. | A kulakan is (a) movement rows sharing one `ref_id` UUID and (b) exactly one `kas_entries` row carrying the same `ref_id`. The kas entry is the header: total, note, timestamp. Supplier records and PO lifecycle are out of scope. |

`GLOSSARY.md` itself needs no edit to stay consistent; three terms should be
added when the implementation lands: **Batal** (kasbon cancelled by a void),
**Struk `TP-`** (number prefix), and **Sesi** (the signed cookie). They are not
written here because this stage writes only architecture artifacts.

### Idempotency keys, decided

`text` UUID, generated once in the browser when a money-moving form is first
submitted (`crypto.randomUUID()` in the action's client caller), **reused on every
retry of that same submission**. Stored uniquely on `sales`, `kasbon_payments`, and
`kas_entries` (manual entries and the single kas row a kulakan posts). Rows written
as a consequence of another keyed row inherit that row's protection and leave the
column `NULL` (a sale's kas entry, a void's kas entry, a kasbon payment's kas
entry) — the parent insert already fails the duplicate. A replay hits a unique
violation, the action catches SQLSTATE `23505`, re-reads the existing row, and
returns `{ ok: true }` with the original result — so a double-click prints one
struk and never posts stock twice. `no_struk` is unique independently: it is the
human handle, the idempotency key is the machine handle.

### Seed (`db/seed.sql`)

3 categories, ~40 produk with realistic warung names/prices (Indomie, kopi
sachet, rokok per bungkus, beras 5kg, gas 3kg, sabun, …), 8 pelanggan, ~30 days of
sales (≈15–40 sales/day, mixed metode incl. a few kasbons with partial payments),
matching `keluar` movements, kas entries for each sale, 2 kulakan, 3 manual kas
entries, 2 opname corrections, all `created_at` backdated and `tanggal` derived
from it, all counters consistent, one kasbon written off and one still active.
The seed must satisfy `v_stok_rekonsiliasi` with `selisih = 0` on every row —
that is the seed's acceptance check, run by `npm run db:seed -- --verify`.

---

## 3. Server action contracts

**Validation posture.** No schema library. Each action runs `lib/validate`
primitives over explicitly named fields; unknown keys are *ignored by
construction* (the action builds a fresh object, it never spreads the argument
into SQL or into a module call), which is the mass-assignment defence. Shape
errors are per-field Indonesian messages in `error.fields`; business-rule errors
are one Indonesian `message` plus a stable `code` the UI may branch on for focus
placement. Business rules that need DB state (stock, tender vs. total, duplicate
SKU) are enforced in SQL (§4) and translated, never pre-checked and trusted.

**Return shape, every action:**

```ts
type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: ErrorCode; message: string; fields?: Record<string, string> } };
```

`fields` is the per-field map the spec calls `fieldErrors`. The client keeps its
prior state on `ok: false` (story 100) — no optimistic stock or kas writes exist
anywhere in the UI.

**Codes:** `AUTH_REQUIRED` `PIN_SALAH` `PIN_THROTTLED` `SETUP_DITUTUP` `VALIDASI`
`SKU_DUPLIKAT` `PRODUK_TIDAK_VALID` `STOK_KURANG` `DISKON_TERLALU_BESAR`
`BAYAR_KURANG` `TOTAL_BERUBAH` `SISA_KURANG` `SUDAH_VOID` `KASBON_SUDAH_DIBAYAR`
`SUDAH_DITUTUP` `KATEGORI_TIDAK_KOSONG` `DB_GAGAL`.

| Action (`app/actions/…`) | Args (validated) | Auth | Side effects (module) | `revalidatePath` | Failure codes |
| --- | --- | --- | --- | --- | --- |
| `setupShop` (setup.ts) | `{ namaToko, pin }` | none — **allowed only while `app_settings` has no row**; the insert itself is `WHERE NOT EXISTS` | `settings.setupShop` (hash first) | `/`, `/kasir` | `SETUP_DITUTUP`, `VALIDASI` |
| `login` (auth.ts) | `{ pin }` | none | `auth.throttleCheck` → `settings.getSettings` → `verifyPin` → `startSession('pemilik')` | — (`redirect` on success) | `PIN_SALAH`, `PIN_THROTTLED`, `VALIDASI` |
| `logout` (auth.ts) | `{}` | session optional | `endSession` | — (`redirect('/login')`) | — |
| `changePin` (auth.ts) | `{ pinLama, pinBaru, pinUlang }` | `requireSession` | `verifyPin` → `hashPin` → `settings.updatePinHash` | — | `PIN_SALAH`, `VALIDASI` |
| `saveSettings` (settings.ts) | `{ namaToko, alamat, telepon, kasirNama, ppnAktif, ppnPersen, strukFooter, izinkanStokMinus }` | `requireSession` | `UPDATE app_settings … updated_at = now()` | `/pengaturan`, `/struk/[id]` (layout), `/` | `VALIDASI` |
| `saveProduct` (products.ts) | `{ id?, sku, nama, kategoriId, satuan, hargaJual, hargaModal, stokMinimum, stokAwal? }` | `requireSession` | insert (+`masuk`/`awal` movement when `stokAwal > 0`) **or** update (never touches `stok`) | `/produk`, `/kasir`, `/` | `SKU_DUPLIKAT`, `VALIDASI` |
| `archiveProduct` (products.ts) | `{ id }` | `requireSession` | `UPDATE products SET arsip = true` | `/produk`, `/kasir` | `PRODUK_TIDAK_VALID` |
| `adjustStock` (stock.ts) | `{ produkId, counted, keterangan }` | `requireSession` | one `koreksi` movement + cache set; no row when the delta is 0 | `/produk/[id]`, `/produk`, `/stok`, `/kasir`, `/laporan` | `PRODUK_TIDAK_VALID`, `VALIDASI` |
| `createKulakan` (stock.ts) | `{ lines: [{ produkId, qty, hargaSatuan }], catatan, idempotencyKey }` (1–50 lines) | `requireSession` | n `masuk` movements + `products.harga_modal` refresh + one kas `keluar` | `/stok`, `/stok/kulakan`, `/produk`, `/kasir`, `/kas`, `/` | `PRODUK_TIDAK_VALID`, `VALIDASI` |
| `saveCategory` (products.ts) | `{ id?, nama, urutan? }` | `requireSession` | insert/rename/reorder | `/produk`, `/kasir` | `VALIDASI` |
| `deleteCategory` (products.ts) | `{ id }` | `requireSession` | delete, rejected when any produk references it | `/produk`, `/kasir` | `KATEGORI_TIDAK_KOSONG` |
| `reorderCategories` (products.ts) | `{ ids: string[] }` (all ids, in order) | `requireSession` | `urutan` rewrite in one batch | `/produk`, `/kasir` | `VALIDASI` |
| `createSale` (sales.ts) | `{ lines: [{ produkId, qty }], diskonTipe, diskonInput, metode, dibayar, pelangganId?, catatan?, idempotencyKey }` | `requireSession` | §4.1: sale, lines, `keluar` movements, kas `masuk`, optional `kasbons` | `/kasir`, `/`, `/transaksi`, `/kas`, `/produk`, `/stok` | `STOK_KURANG`, `DISKON_TERLALU_BESAR`, `BAYAR_KURANG`, `TOTAL_BERUBAH`, `PRODUK_TIDAK_VALID`, `VALIDASI` |
| `voidSale` (sales.ts) | `{ saleId, alasan }` | `requireSession` | §4.2: `masuk` movements, kas `keluar`, kasbon `batal`, sale `void` | `/transaksi`, `/transaksi/[id]`, `/`, `/kas`, `/produk`, `/kasbon`, `/laporan` | `SUDAH_VOID`, `KASBON_SUDAH_DIBAYAR`, `VALIDASI` |
| `addKasEntry` (kas.ts) | `{ arah, kategori, nominal, keterangan, idempotencyKey }` | `requireSession` | one manual `kas_entries` row (immutable thereafter) | `/kas`, `/` | `VALIDASI` |
| `closeKas` (kas.ts) | `{ tanggal, saldoFisik, catatan? }` | `requireSession` | one `kas_closures` row; unique `tanggal` is the rule | `/kas`, `/` | `SUDAH_DITUTUP`, `VALIDASI` |
| `createKasbon` (kasbon.ts) | `{ pelangganId, nominal, keterangan?, jatuhTempo? }` | `requireSession` | `kasbons` row only — **no kas entry** | `/kasbon`, `/pelanggan`, `/` | `VALIDASI` |
| `payKasbon` (kasbon.ts) | `{ kasbonId, nominal, idempotencyKey }` | `requireSession` | §4.3: `sisa` decrement, kas `masuk`, payment row | `/kasbon`, `/kasbon/[id]`, `/kas`, `/` | `SISA_KURANG`, `VALIDASI` |
| `writeOffKasbon` (kasbon.ts) | `{ kasbonId, alasan }` | `requireSession` | `status='dihapuskan'`; no kas entry, no stock change | `/kasbon`, `/kasbon/[id]`, `/` | `VALIDASI` |
| `addCustomer` (pelanggan.ts) | `{ id?, nama, telepon?, catatan? }` | `requireSession` | `pelanggan` insert/update | `/pelanggan`, `/kasbon` | `VALIDASI` |

20 actions. Everything not listed is a read (`page.tsx` + `lib/*`), and every
read path re-checks the session in `(app)/layout.tsx` before any query runs.

**Why nothing needs a route handler:** filters live in `searchParams` (a
navigation re-renders the Server Component), the receipt is a page, and no
external caller exists. The only `GET` surfaces are pages.

---

## 4. Transaction design

`@neondatabase/serverless` over HTTP has no interactive transactions: a batch is
built *before* execution, so **no statement can branch on another's result**. Two
consequences shape everything below:

1. Values that depend on DB state (prices, totals, tax, next `no_struk`) are
   computed **inside SQL**, not in TypeScript and not client-side.
2. A rejected batch cannot "return early"; it must **raise**, which aborts every
   prior statement in the batch. `tp_assert(cond, kode)` is that mechanism, and
   it raises `P0001` with `app:<KODE>`, translated by `lib/db` into `AppError`.

`computeSaleTotals` remains the pure arithmetic seam and the client's preview; the
SQL is the authority. A DB seam test asserts the stored totals equal
`computeSaleTotals` for the same inputs, so the two cannot drift silently.

### 4.1 `createSale` — one batch, 7 statements, one round trip

Ids generated in Node: `saleId`, `lineIds[]`, `movementIds[]`, `kasId`,
`kasbonId`. `tanggal = businessDate()`, `tanggalCompact = dateCompact(tanggal)`,
`n = lines.length`.

**S1 — sale row, counter, prices, totals (one CTE statement).**

```sql
with v as (
  select * from unnest($produkIds::text[], $qtys::int[]) as t(produk_id, qty)
), p as (
  select v.produk_id, v.qty, pr.nama, pr.sku, pr.harga_jual, pr.harga_modal
  from v join products pr on pr.id = v.produk_id and not pr.arsip
), t as (
  select coalesce(sum(harga_jual * qty), 0)::integer as subtotal,
         coalesce(sum(qty), 0)::integer           as jumlah_item
  from p
), d as (
  select subtotal, jumlah_item,
         case when $diskonTipe = 'persen'
              then round(subtotal * $diskonInput / 100.0)::integer
              else $diskonInput end as diskon
  from t
), tax as (
  select coalesce(max(ppn_persen), 0) as ppn_persen from app_settings where id = 'toko' and ppn_aktif
), tot as (
  select d.subtotal, d.jumlah_item, d.diskon,
         case when (select ppn_persen from tax) > 0
              then round((d.subtotal - d.diskon) * (select ppn_persen from tax) / 100.0)::integer
              else 0 end as ppn_nominal,
         (select ppn_persen from tax) as ppn_persen
  from d
), c as (
  insert into doc_counters (kunci, nilai) values ('struk:' || $tanggal, 1)
  on conflict (kunci) do update set nilai = doc_counters.nilai + 1
  returning nilai
)
insert into sales (id, no_struk, idempotency_key, tanggal, jumlah_item, subtotal,
                   diskon_tipe, diskon_input, diskon, ppn_persen, ppn_nominal, total,
                   metode, dibayar, kembalian, pelanggan_id, kasir, catatan)
select $saleId,
       'TP-' || $tanggalCompact || '-' || lpad(c.nilai::text, 4, '0'),
       $idempotencyKey, $tanggal::date, tot.jumlah_item,
       tot.subtotal, $diskonTipe, $diskonInput, tot.diskon, tot.ppn_persen, tot.ppn_nominal,
       tot.subtotal - tot.diskon + tot.ppn_nominal,
       $metode,
       case $metode when 'tunai' then $dibayar
                    when 'kasbon' then least($dibayar, tot.subtotal - tot.diskon + tot.ppn_nominal)
                    else tot.subtotal - tot.diskon + tot.ppn_nominal end,
       case $metode when 'tunai' then $dibayar - (tot.subtotal - tot.diskon + tot.ppn_nominal) else 0 end,
       $pelangganId,
       coalesce((select kasir_nama from app_settings where id = 'toko'), 'pemilik'),
       $catatan
from tot, c
returning *;
```

**No `WHERE` guard on the insert, deliberately.** A data-modifying CTE (`c`) runs
whether or not the outer `INSERT … SELECT` produces a row, so filtering the insert
would still burn a `no_struk` — and the batch would commit. Instead the table
constraints do the rejecting, which rolls the entire statement back, counter
included:

| Constraint | Rejection |
| --- | --- |
| `sales_diskon_check (diskon <= subtotal)` | discount above subtotal (story 25) |
| `sales_kembalian_check (kembalian >= 0 …)` | tunai tender below total (story 30) |
| `sales_dibayar_check (dibayar <= total or metode = 'tunai')` | Kasbon down payment above total |
| `sales_kasbon_pelanggan_check` | Kasbon sale without a Pelanggan (story 77) |
| `sales_total_check` | arithmetic drift between JS and SQL, ever |
| `sales_jumlah_item_check (> 0)` | every line archived |

`lib/db` maps `23514` + constraint name to `DISKON_TERLALU_BESAR`,
`BAYAR_KURANG`, `TOTAL_BERUBAH`, `PRODUK_TIDAK_VALID`. A duplicate
`idempotency_key` or `no_struk` raises `23505` in this statement; for the key, the
action re-reads the committed sale and returns it with `ok: true`.

`p` drops archived products, so an archived line would silently leave the
subtotal — S5 catches that. A sale whose products all became archived fails
`sales_jumlah_item_check`.

**S2 — lines, prices re-read from `products`.**

```sql
insert into sale_lines (id, sale_id, produk_id, nama_produk, sku, qty, harga_jual, harga_modal, subtotal)
select g.id, $saleId, pr.id, pr.nama, pr.sku, g.qty, pr.harga_jual, pr.harga_modal, pr.harga_jual * g.qty
from unnest($lineIds::text[], $produkIds::text[], $qtys::int[]) as g(id, produk_id, qty)
join products pr on pr.id = g.produk_id
join sales s on s.id = $saleId
where not pr.arsip
returning *;
```

**S3 — stock guard + movements (one CTE statement).**

```sql
with v as (
  select * from unnest($produkIds::text[], $qtys::int[]) with ordinality as t(produk_id, qty, ord)
), upd as (
  update products p
     set stok = p.stok - v.qty, updated_at = now()
    from v
   where p.id = v.produk_id
     and (p.stok >= v.qty or $izinkanStokMinus)
  returning p.id, p.stok, v.qty, v.ord
), mov as (
  insert into stock_movements (id, produk_id, jenis, qty_delta, stok_setelah, ref_type, ref_id, keterangan)
  select m.id, upd.id, 'keluar', -upd.qty, upd.stok, 'penjualan', $saleId, ''
  from upd
  join unnest($movementIds::text[]) with ordinality as m(id, ord) on m.ord = upd.ord
  returning 1
)
select count(*)::integer as terjual from upd;
```

The pattern is what matters: **a movement row exists only for the products whose
guarded update matched.** `ord` keeps the Node-generated movement ids paired with
their product. Cart lines are merged by `produkId` before the batch is built
(story 21), because `UPDATE … FROM` has undefined behaviour when the source
produces two rows for the same target row.

`AND p.stok >= v.qty` is the whole race safety. Two concurrent cashiers decrement
the same product: the first `UPDATE` takes the row lock, the second blocks, then
under READ COMMITTED re-evaluates the predicate against the *new* row version
(EvalPlanQual) — sees the decremented `stok` — and either matches (correct stok,
both sales succeed) or matches nothing (that line is absent from `upd`, so its
movement is absent). No read-then-write window exists, and no `SELECT … FOR UPDATE`
is needed.

**S4 — `select tp_assert((select count(*) from stock_movements where ref_type = 'penjualan' and ref_id = $saleId) = $n, 'STOK_KURANG')`.**
Rolls back the sale, the lines, the counter and the partial stock update. The UI
shows which lines are short from a re-read of the product grid.

**S5 — `select tp_assert((select count(*) from sale_lines where sale_id = $saleId) = $n and (select subtotal from sales where id = $saleId) = (select sum(subtotal) from sale_lines where sale_id = $saleId) and (select jumlah_item from sales where id = $saleId) = (select sum(qty) from sale_lines where sale_id = $saleId), 'TOTAL_BERUBAH')`.**
This is the interleaving detector: a price edited between S1 and S2 (or a product
archived between them) makes the stored total disagree with the lines. Treated as
"reload the cart", which is the truthful message.

**S6 — kas entry, only when money entered the drawer.**

```sql
insert into kas_entries (id, tanggal, arah, kategori, nominal, ref_type, ref_id, keterangan)
select $kasId, tanggal, 'masuk', metode, dibayar, 'penjualan', id, 'Penjualan ' || no_struk
from sales where id = $saleId and dibayar > 0 and status = 'selesai';
```

**S7 — kasbon row, only for a Kasbon sale with a remaining balance.**

```sql
insert into kasbons (id, pelanggan_id, sale_id, nominal_awal, sisa, status, keterangan)
select $kasbonId, pelanggan_id, id, total, total - dibayar, 'aktif', 'Kasbon ' || no_struk
from sales where id = $saleId and metode = 'kasbon' and total > dibayar;
```

S1 and S2 `RETURNING *` give the receipt view model; no extra `SELECT` is needed.
Interleaving that is *allowed*: a concurrent price change (caught by S5), a
concurrent archive (caught by S5), a concurrent sale of the same product
(serialized by S3 and correct).

**DEVIATION from spec step 3/4** ("re-read produk inside the transaction, compute
with the pure module"): with the HTTP driver, a read cannot precede a decision in
the same transaction. The read, the arithmetic and the write are one SQL statement
(S1). The pure module keeps its spec-mandated role as the tester of the arithmetic
and the client's preview. Rationale and consequences: ADR 0001.


### 4.2 `voidSale` — 6 statements

Race safety comes from a **partial unique index**, not from a status re-read:
`stock_movements_void_once_idx (ref_id, produk_id) where ref_type = 'void'`.

**S1** `select tp_assert(exists(select 1 from sales where id = $saleId and status = 'selesai'), 'SUDAH_VOID')`.
**S2** `select tp_assert(not exists(select 1 from kasbon_payments p join kasbons k on k.id = p.kasbon_id where k.sale_id = $saleId), 'KASBON_SUDAH_DIBAYAR')`.
**S3** restore stock and write the movements:

```sql
with l as (select produk_id, qty from sale_lines where sale_id = $saleId),
upd as (update products p set stok = p.stok + l.qty, updated_at = now()
        from l where p.id = l.produk_id returning p.id, p.stok, l.qty),
mov as (insert into stock_movements (id, produk_id, jenis, qty_delta, stok_setelah, ref_type, ref_id, keterangan)
        select gen_random_uuid(), upd.id, 'masuk', upd.qty, upd.stok, 'void', $saleId, $alasan
        from upd returning 1)
select count(*)::integer from upd;
```

A second concurrent void blocks on the unique index, then fails with `23505`,
which aborts its whole batch — including its stock restore. No `+qty` is applied
twice.

**S4** `insert into kas_entries (…) select gen_random_uuid(), tanggal, 'keluar', 'void', dibayar, 'void', id, 'Void ' || no_struk from sales where id = $saleId and dibayar > 0`.
**S4** `insert into kas_entries (…) select gen_random_uuid(), tanggal, 'keluar', 'void', dibayar, 'void', id, 'Void ' || no_struk from sales where id = $saleId and dibayar > 0`.
**S5** `update kasbons set status = 'batal', keterangan = keterangan || ' (void)' where sale_id = $saleId and status = 'aktif'` — an unpaid Kasbon is cancelled with the sale (settled comment), a paid one never reaches here (S2).
**S6** `update sales set status = 'void', void_alasan = $alasan, void_at = now() where id = $saleId and status = 'selesai' returning *`.
The `where status = 'selesai'` is belt-and-braces on top of S3's index.

Original lines, original movements and the receipt reprint are never mutated;
`status='void'` is the only state change, and every report filters it.

### 4.3 `payKasbon` — 4 statements

The guard is a **lock-taking assert**, so the later statements cannot race:

**S1** locks the kasbon row and rejects in one statement (the lock is held to the
end of the transaction, so a concurrent payment blocks here and re-reads the
committed `sisa`):

```sql
select tp_assert(
         coalesce(max(case when k.sisa >= $nominal and k.status = 'aktif' then true else false end), false),
         'SISA_KURANG')
from (select sisa, status from kasbons where id = $kasbonId for update) k;
```

Missing kasbon ⇒ empty set ⇒ `coalesce(…, false)` ⇒ same code ("Kasbon tidak
ditemukan atau sisa kurang dari nominal").

**S2** decrement, no guard needed (the row is ours until commit):

```sql
update kasbons set sisa = sisa - $nominal,
                   status = case when sisa - $nominal = 0 then 'lunas' else 'aktif' end
 where id = $kasbonId
returning *;
```

**S3** the kas `masuk` (`ref_type='kasbon_pelunasan'`, `ref_id = $kasbonId`).
**S4** `insert into kasbon_payments (id, kasbon_id, nominal, tanggal, kas_entry_id, keterangan, idempotency_key) values (…)`.
A duplicate `idempotency_key` raises `23505` here and rolls back S1–S4; the action
re-reads by key and returns the original payment with `ok: true`.

Story 81 (`lunas` at zero sisa) and story 80 (one kas `masuk` per payment) are
both consequences of S2/S3 living in the same batch.


`writeOffKasbon`: `update kasbons set status = 'dihapuskan', keterangan = … where id = $id and status = 'aktif'` — one statement, no kas, no stock.

### 4.4 `createKulakan` — 3 statements

**S1** movements + cache + last cost in one CTE:

```sql
with v as (select * from unnest($produkIds::text[], $qtys::int[], $hargas::int[]) as t(produk_id, qty, harga)),
upd as (update products p set stok = p.stok + v.qty, harga_modal = v.harga, updated_at = now()
        from v join products pr on pr.id = v.produk_id and not pr.arsip
        where p.id = v.produk_id returning p.id, p.stok, v.qty, v.harga),
mov as (insert into stock_movements (id, produk_id, jenis, qty_delta, stok_setelah, harga_modal_satuan, ref_type, ref_id, keterangan)
        select gen_random_uuid(), upd.id, 'masuk', upd.qty, upd.stok, upd.harga, 'kulakan', $kulakanId, $catatan
        from upd returning 1)
select count(*)::integer, coalesce(sum(upd.qty * upd.harga), 0)::integer from upd;
```

**S2** `select tp_assert((select count(*) from stock_movements where ref_type='kulakan' and ref_id = $kulakanId) = $n, 'PRODUK_TIDAK_VALID')`.
**S3** the single kas `keluar`, computed from the movements (so the amount can never
disagree with what was received):

```sql
insert into kas_entries (id, tanggal, arah, kategori, nominal, ref_type, ref_id, keterangan, idempotency_key)
select $kasId, $tanggal, 'keluar', 'kulakan', sum(qty_delta * harga_modal_satuan), 'kulakan', $kulakanId, $catatan, $idempotencyKey
from stock_movements where ref_type = 'kulakan' and ref_id = $kulakanId;
```

A resubmitted kulakan collides on `kas_entries_idempotency_key_key` (`23505`),
which rolls back the stock-in too; the action re-reads the existing kas entry by
key and returns the original total. This mirrors the sale's key: one user intent,
one post.

### 4.5 `adjustStock` (opname) — Serializable, one statement + retry

An opname sets an absolute count while an interleaved sale changes it by a delta;
building a correct `qty_delta` needs the pre-update value, which no single
READ COMMITTED statement can guarantee. So this batch runs at
`isolationLevel: 'Serializable'`; `runBatch` retries once on `40001`/`40P01`.

```sql
with cur as (select stok as lama from products where id = $produkId and not arsip),
upd as (update products p set stok = $counted, updated_at = now()
        from cur where p.id = $produkId returning p.stok as baru),
mov as (insert into stock_movements (id, produk_id, jenis, qty_delta, stok_setelah, ref_type, ref_id, keterangan)
        select gen_random_uuid(), $produkId, 'koreksi', upd.baru - cur.lama, upd.baru, 'opname', $opnameId, $keterangan
        from upd, cur where upd.baru <> cur.lama returning 1)
select coalesce((select baru - lama from upd, cur), 0) as delta;
```

Zero difference ⇒ no movement row, `delta = 0`, nothing to record (spec).
`counted < 0` is rejected by validation; the DB `check` on `stock_movements`
(`qty_delta <> 0`) is the backstop.

### 4.6 `closeKas` — 1 statement

```sql
insert into kas_closures (id, tanggal, saldo_tercatat, saldo_fisik, selisih, catatan)
select $id, $tanggal, b.saldo, $saldoFisik, $saldoFisik - b.saldo, $catatan
from (select coalesce(sum(case arah when 'masuk' then nominal else -nominal end), 0)::bigint as saldo
      from kas_entries where tanggal <= $tanggal) b
returning *;
```

A second close of the same `tanggal` raises `23505` on `kas_closures_tanggal_key`
→ `SUDAH_DITUTUP`. Story 73 is therefore a database rule, not app logic.

### 4.7 `addKasEntry` — 1 statement

`insert into kas_entries (…, idempotency_key) values (…, $key)`; duplicate key →
`23505` → re-read by key → `ok: true`. Manual entries are append-only: no update
and no delete path exists in any module.

### What cannot interleave, and why

| Flow | Protection |
| --- | --- |
| Two sales of the same product | Guarded `UPDATE … WHERE stok >= qty` (row lock + EvalPlanQual) |
| Same sale submitted twice | `sales.idempotency_key` unique |
| Two voids of one sale | `stock_movements_void_once_idx` partial unique |
| Two kasbon payments racing | `SELECT … FOR UPDATE` guard locks the kasbon row |
| Same payment submitted twice | `kasbon_payments.idempotency_key` unique |
| Same kulakan submitted twice | `kas_entries.idempotency_key` unique (the kulakan's kas row) |
| Two closes of one date | `kas_closures.tanggal` unique |
| Two sales at the same millisecond | `doc_counters` counter row + `on conflict do update` (atomic increment) |
| Opname vs. concurrent sale | `Serializable` batch + single retry |

---

## 5. Security boundaries

### Trust boundaries

| Boundary | Crossing point | What crosses |
| --- | --- | --- |
| Browser → server | Server Action POST | cart lines, qty, discount, tender, ids, `idempotency_key`, strings |
| Browser → server | page `GET` with `searchParams` | filters, ids, date ranges |
| Server → Neon | HTTPS (one request per batch) | parameterized SQL + `DATABASE_URL` |
| Server → browser | RSC payload / cookie | rendered data, `tp_session` |

Nothing crosses the other way that needs trusting: prices, totals, tax, `no_struk`,
stock, kas balances and the cashier label are **never** taken from the request.

### Where the session is verified

Three layers, one authority:

1. `src/proxy.ts` — cheap HMAC verify of `tp_session`, redirects unauthenticated
   page requests to `/login` and configured shops away from `/setup`. Optimistic
   only; it does **no** DB work. Proxy runs on the Node.js runtime (Next 16
   default), so `node:crypto` is available.
2. `src/app/(app)/layout.tsx` — `await requireSession()` before rendering any
   child. A page cannot read data without it.
3. **Every server action** — first line is `await requireSession()` (except
   `login`, `setupShop`). This is the enforcement point that matters: actions are
   reachable by direct POST, so UI gating is not enforcement.

`getSettings()` is `cache()`-scoped to the request, so the guard and the query in
the same render share one read.

### Cookies

`tp_session`, value `base64url(payload).base64url(hmacSHA256(payload))`,
payload `{ v: 1, iat, exp, actor }`, `exp = iat + 12h` (absolute, no refresh, no
sliding window). `HttpOnly`, `SameSite=Lax`, `Secure` when `NODE_ENV !== 'development'`,
`Path=/`, no `Domain`. Verify: length check, constant-time compare of the MAC,
then `v === 1` and `exp > now`. `AUTH_SECRET` is required at boot (`lib/db` /
`lib/auth` throw on import when absent) and is never referenced in a client
module.

### CSRF posture for Server Actions

Server Actions only accept `POST` and Next compares the request `Origin` against
`Host`/`X-Forwarded-Host`, rejecting mismatches before the action runs; the cookie
is `SameSite=Lax`, so a cross-site form POST carries no session. Together that is
sufficient — **no CSRF token is added**, and no action trusts `Referer`. Action
requests are capped at the default 1 MB body; the largest legitimate payload
(a 60-line cart) is a few KB, so the default stays. No `allowedOrigins` entry is
needed on Vercel (same-origin deployment).

### PIN handling and throttling

- 4–6 digits, validated by shape before hashing; `scrypt(N=16384, r=8, p=1)`,
  16-byte random salt, `timingSafeEqual` on the derived key, stored as
  `scrypt$N$r$p$salt-b64$hash-b64`.
- `login` requires `throttleCheck(ipKey)` before the DB read; on failure it calls
  `throttleFail`, on success `throttleClear`. 5 failures / 5 minutes per IP
  (`x-forwarded-for` first hop; Vercel sets it, the client cannot forge the left
  entry through the platform).
- `changePin` requires the current PIN **and** goes through the same throttle, so
  a stolen session cannot be used to grind the old PIN.
- **Accepted risk:** the counter is per process instance and resets on redeploy.
  Single-device, single-tenant deployment (ADR 0002); the upgrade path is a
  `pin_attempts` table, which no v1 code depends on.

### First run

`setupShop` and `/setup` are open only while `app_settings` has no row. The action
enforces it with `insert … select … where not exists (select 1 from app_settings)`
— the row's absence is the lock, and the insert is atomic with the check, so two
concurrent setup submissions produce one row and one `SETUP_DITUTUP`. `/setup`
returns `notFound()` once the row exists.

### Input validation, mass assignment, SQL

- Every action validates named fields through `lib/validate`; unvalidated fields
  are dropped by construction (no `{...input}` spread into a module call or SQL).
- Numbers are integers: `int()` rejects `"12.5"`, `"1e3"`, `NaN`, negatives where
  disallowed. Rupiah fields pass through `parseRupiah` and the `RUPIAH_MAKS`
  ceiling.
- SQL is always a tagged template (`sql\`…\``) or `sql.query(text, params)` with
  `$1`/`$2` placeholders. `sql.unsafe` is banned by review, and no statement takes a
  dynamic identifier: Laporan sort columns are chosen from a fixed map, not
  interpolated.
- Server-only modules (`db`, `auth`, `settings`, every `lib/*` domain module) are
  never imported by a `'use client'` file; they touch `node:crypto`/env, so a
  stray import fails the build rather than leaking a value.
- **No secret is client-visible.** `DATABASE_URL` and `AUTH_SECRET` are read only
  inside server-only modules, no `NEXT_PUBLIC_*` variable exists, and the only
  cookie the browser holds is `HttpOnly` and therefore unreadable to JS.

### Print route

`/struk/[id]` sits inside `(app)` and therefore requires a session. There is no
public receipt link, no signed URL, no shareable token: a struk carries customer
names and shop takings, and the device is at the counter. `window.print()` on
open; `@media print` hides chrome; no PDF service, no queue.

### Accepted risks (recorded, not fixed here)

1. **Attribution is per-shop, not per-person.** One PIN, one `kasir_nama`; every
   sale, void and close is attributed to that label. A shared device with a
   shared PIN cannot produce a per-person audit trail (ADR 0002). The columns
   (`sales.kasir`, `void_at`, `kas_closures`) exist so per-staff PINs need no
   migration.
2. **No idle lock.** A register left open on the counter is usable for up to 12h
   (settled comment; story 7's explicit logout is the control).
3. **Throttle resets on redeploy / is per instance.**
4. **`/transaksi` and `/laporan` expose full history to anyone with the PIN.**
   There are no roles (out of scope), so the PIN *is* the authorization model.
5. **No audit log beyond the rows themselves.** Append-only discipline (kas,
   movements) and `void_*` fields are the audit trail.

---

## 6. Reliability + performance

### Connection and round trips

`neon(DATABASE_URL)` is created once at module scope and reused for the life of
the function instance — there is no pool to configure and no connection to drain
(the HTTP driver issues an HTTPS request per query; the driver's connection
cache is now always on, `fetchConnectionCache` is deprecated and ignored). The
performance unit is therefore **round trips, not connections**:

- every read page = **one** `readBatch` (`sql.transaction(…, { readOnly: true })`),
  which also gives a consistent snapshot: the dashboard's omzet, kas balance and
  outstanding kasbon are read at the same instant, so they cannot disagree;
- every mutation = **one** `runBatch`;
- `login` = 1 read + scrypt (~60–100 ms), the slowest interaction in the app.

### Query budget per route

| Route | Round trips | Statements | Notes |
| --- | --- | --- | --- |
| `/login` | 1 | 1 | settings row only |
| `/setup` | 1 | 1 | existence check |
| `/` dashboard | 1 | 6 | today totals, 7-day series, low stock (≤5), kas balance, recent sales (≤5), kasbon outstanding |
| `/kasir` | 1 | 3 | settings, active products, categories |
| `/produk` | 1 | 2 | list + `count(*) over()`, categories |
| `/produk/[id]` | 1 | 3 | product, movements page, 30-day qty/gross |
| `/stok` | 1 | 2 | movements list, low-stock list |
| `/transaksi` | 1 | 1 | list + window count |
| `/transaksi/[id]` | 1 | 3 | sale + lines (`json_agg`), kas entry, kasbon |
| `/kas` | 1 | 2 | entries with running balance, closure of the open date |
| `/kasbon` | 1 | 2 | outstanding grouped, recent kasbons |
| `/laporan` | 1 | 6 | per-day series, totals, top produk ×2, method split, kas summary, stok value |
| `/struk/[id]` | 1 | 2 | sale + lines, settings footer |
| any action | 1 | 1–7 | see §4 |

No route exceeds 6 statements, i.e. one HTTP request. `proxy.ts` adds no DB work.

### Indexes on the hot paths

`sales (tanggal, status)` (every report and the transaksi filter),
`sales (created_at desc)` (recent list, dashboard), `sale_lines (sale_id)`,
`sale_lines (produk_id)` (top-produk and the void join), `stock_movements
(produk_id, created_at desc)` (per-product history), `stock_movements (ref_type,
ref_id)` (void/kulakan lookups), `kas_entries (tanggal, arah)`, `kas_entries
(created_at)` (running balance order), `kas_entries (ref_type, ref_id)`,
`kasbons (pelanggan_id, status)`, `kasbon_payments (kasbon_id, created_at desc)`,
`products (arsip, kategori_id)`, `products (lower(nama))`, unique `products (sku)`.
The low-stok filter (`stok <= stok_minimum`) stays a scan: 800 rows, once per
dashboard render.

### Pagination, decided

**Offset (`limit`/`offset`) for every back-office table**, `limit = 50`, with a
`count(*) over()` total so the toolbar can show "1–50 dari 214". Safe because
every list is date-bounded or capped (transaksi by range, kasbon by status, kas by
range) and ordering is deterministic (`… , id` as the final tiebreak). **Keyset is
not used** — two strategies would be two code paths and two bug surfaces for a
data volume (≤ low hundreds of thousands of rows over years) where offsets stay
shallow.

The one exception is the register's product search: `LIMIT 60`, no offset, no
count — it is a typeahead, not a table (`WHERE arsip = false AND (nama ILIKE
$q OR sku ILIKE $q)`, ordered by `nama`, falls back to the category grid when the
query is empty).

### Caching and freshness, decided

- **Nothing is cached with `'use cache'`.** Every authenticated route reads the
  session cookie, which already opts the route out of prerendering under
  `cacheComponents: true`; data is read per request. `noStore()` is therefore
  unnecessary and is not used.
- The dashboard is fresh on every render by construction (story 74: one number
  per moment, enforced by the single `readBatch`).
- **`revalidatePath` is the only invalidation mechanism**, called by the action
  that caused the change (targets in §3). Paths are literal; no
  `revalidatePath('/', 'layout')` blanket calls.
- If DB latency ever dominates, the first lever is `'use cache: private'` on the
  register's product grid with a tag bumped by `saveProduct`/`createSale` — not a
  cache on the dashboard.
- `staleTimes`, ISR and CDN caching are not used: the whole app is behind a
  session cookie.

### Timeouts and failure behaviour

Vercel Node functions default to a 60 s ceiling (Fluid compute allows more); the
architecture assumes **nothing needs more than 5 s** and sets `maxDuration = 15`
on the `(app)` segment as a tripwire. `runBatch` retries once on `40001`/`40P01`
only (serialization/deadlock); it never retries on `23505` — a unique violation is
information, not noise. A dropped connection mid-action leaves the client with
`ok: false` and its prior state intact (story 100); the retry reuses the same
`idempotency_key`, so a sale that actually committed returns the committed sale
rather than posting a second one. No cron, no queue, no background job: every
write happens inside the request that asked for it.

---

## 7. Prefactoring opportunities

Do these first; each one unblocks parallel tickets and none of them is a feature.

1. **`db/schema.sql` + `db/setup.mjs` + `npm run db:setup`/`db:seed`/`test`** —
   including `tp_assert`, the reconciliation view and both unique indexes for
   void/kasbon-sale. Nothing else can be built or tested before this exists.
2. **`db/seed.sql`** with the realistic warung dataset (§2) — unblocks every
   screen's visual work and the dashboard/report queries, and it is itself a
   reconciliation test (`selisih = 0`).
3. **`src/lib/db.ts`** (`sql`, `runBatch`, `readBatch`, `dbError`, `AppError`) —
   15 lines of wrapper that every module needs; the `23505`/`P0001`/`40001`
   translation lives here once.
4. **`src/lib/money.ts` + `src/lib/date.ts`** — pure, testable with `node --test`
   with no DB and no Next, and needed by both the register and every table.
5. **`src/lib/auth.ts` + `src/lib/settings.ts`** — session cookie, `requireSession`,
   throttle, the settings row. Every other page and action depends on the layout
   gate existing.
6. **`src/proxy.ts` + `(app)/layout.tsx` + `(auth)/login`** — the auth shell, so
   feature tickets land in an already-guarded route group.
7. **`src/lib/validate.ts`** — without it, twenty actions each grow their own
   ad-hoc parsing.
8. **`.env.example`** (`DATABASE_URL`, `AUTH_SECRET`) and a boot guard that fails
   loudly on a missing `AUTH_SECRET`. Cheap, prevents a silently unsigned cookie.
9. **Design tokens / shared formatter import path** (from stage 3): the rupiah and
   date formatters must be the *same* functions in the register, the tables and
   the struk (stories 37, 97) — decide the import path before UI tickets start.

`next.config.ts` needs no change: `cacheComponents: true` and the Turbopack CSS
loader are already wired, and the action body limit stays at the default.

---

## 8. Open questions

1. **Does a written-off kasbon (or a kasbon cancelled by a void) appear in Laporan
   as a loss?** `writeOffKasbon` posts no kas entry (inventing cash flow would
   corrupt the drawer count) and a `dihapuskan`/`batal` kasbon is excluded from
   omzet, so a write-off currently vanishes from every figure. Owner decision
   needed: either leave it as a memory-only event on the kasbon screen, or add a
   `kas_entries` kategori `piutang_dihapuskan` that is excluded from the drawer
   balance but shown in Laporan. Architecture supports either; the third option
   (mutating the sale) is rejected.
2. **How does a voided sale's struk reprint present itself?** Data is settled
   (`status='void'`, `void_at`, `void_alasan`); the visual treatment ("DIBATALKAN"
   banner vs. a separate print layout) belongs to stage 3.
3. **Does the pelanggan directory need de-duplication** (same phone, two names) or
   is a free-text directory enough for v1? No unique constraint is proposed, since
   two "Bu Ani" in one kampung are real. If the owner wants it, the rule is
   `unique (telepon) where telepon <> ''`.

Nothing else in the spec is unresolved; every other open question in the spec was
settled by its `## Comments` table and is implemented as written, with the two
flagged deviations (S1-computes-totals in §4.1, and the `izinkan_stok_minus`
reading below).

**DEVIATION (flagged for the quality gate):** the settled comment table says
"no override in v1" for negative stock, while stories 34 and 95 require a toggle.
The schema keeps `app_settings.izinkan_stok_minus` (default `false`) and the guard
in §4.1 reads it (`or $izinkanStokMinus`). With the default the behaviour is
exactly the settled decision — sales are blocked — so the safe reading wins and
stories 34/95 are satisfied without any risk of accidental oversell. Dropping the
column later is a one-line change if the gate prefers the stricter reading.

---

## 9. Amendment 2026-12-14 — authoritative rulings

This section overrides any conflicting line above, in `/spec.md`, `/design.md`, or in a ticket. Implementers follow §9 first.

### 9.1 The kas book is the **drawer**, not revenue

`kas_entries` records physical cash only. Revenue by method lives in `sales`. Posting rules (all `tanggal = businessDate()` at write time):

| Event | Row | nominal |
| --- | --- | --- |
| Penjualan `tunai` | `masuk`, kategori `penjualan` | `total` (money kept, **not** `dibayar`) |
| Penjualan `qris` / `transfer` / `debit` | **none** | — |
| Penjualan `kasbon` with DP > 0 | `masuk`, kategori `penjualan` | `dibayar` |
| Pelunasan kasbon | `masuk`, kategori `kasbon_pelunasan` | payment amount (cash) |
| Void of a `tunai` sale | `keluar`, kategori `void` | `total` |
| Void of a non-cash sale | **none** | — |
| Kulakan | `keluar`, kategori `kulakan` | `total` |
| Manual kas | `masuk`/`keluar` | as entered |

Consequences: `saldo_tercatat = SUM(kas_entries)` is the expected drawer (dashboard kas chip, `/kas`, close form, laporan kas section all use it). Method split and omzet come from `sales` only.

Kasbon DP: **reject** `dibayar > total` with `BAYAR_KURANG`; never clamp. `sales_dibayar_check` stays as the backstop.

Void: reversal posts on **today's** business date; `ref_id` keeps the link to the sale. Reject any posting (void, kasbon payment, manual entry) when a `kas_closures` row exists for that date, error `SUDAH_DITUTUP`. Void still requires reason ≥ 8 chars and typed `no_struk`. An unpaid linked kasbon becomes `batal` in the same batch (including one in `dihapuskan`). A kasbon with payments blocks the void.

Write-off (`dihapuskan`) posts no kas row and no revenue adjustment; it is reported as its own line in Laporan ("piutang dihapuskan"). Documented, not invented beyond that.

### 9.2 Checkout integrity

- Duplicate `produk_id` in one sale payload is **rejected** server-side with `VALIDASI` (`Duplikat produk dalam keranjang`), not merged.
- `computeSaleTotals` **rejects** `diskon > subtotal` (no clamp); the client renders `Diskon melebihi subtotal`.
- `sales.subtotal/total` are computed in SQL from `products` prices; `computeSaleTotals` exists for the client preview and for the test that they agree.
- Negative stock: the toggle ships (`app_settings.izinkan_stok_minus`, default `false`). When `false`, the guarded update blocks the sale with `STOK_KURANG`; when `true`, stock may go negative and the movement still records. Stories 33/34/95 win over the earlier "no override" note.
- Idempotency replay read `getSaleByKey(idempotencyKey)` lives in `lib/sales-checkout.ts` (ticket 03).

### 9.3 Route and naming corrections

- Login route is `/masuk` everywhere (`/login` above is stale). `proxy.ts`, `requireSession()`, and `next=` building use `/masuk`.
- Sale number prefix is `TP-YYYYMMDD-NNNN` everywhere; `INV-` is stale.
- Receipt lives in route group `(print)` with `(print)/layout.tsx` calling `requireSession()` unconditionally and importing `print.css` (owned by ticket 06). No `globals.css` edits from 06/12.
- No `/pelanggan` route. The directory is `/member` (see 9.4) and the Kasbon page's second tab.
- Every route group layout (`(app)`, `(kasir)`, `(print)`) calls `requireSession()` as its first statement. Layouts are the page-level authority; actions are the mutation authority.
- Setup form: nama toko + PIN + confirm. `setupShop({namaToko, pin})`; `kasir_nama` keeps its column default `pemilik`.
- Login throttle window: 5 failures / **5 minutes**, cleared on success.
- Session cookie sets `maxAge: 43200` (12h) alongside the token `exp`.
- `nilaiStok()` and `searchProducts()` ship from `lib/products.ts`.
- `adjustStock` first asserts the product exists and is not archived (`PRODUK_TIDAK_VALID`).
- `saveSettings` revalidates `/pengaturan`, `/`, `/kas`, `/member`; not a dynamic literal.
- Ticket 12 is blocked by 11.

### 9.4 Member + receipt delivery (new scope)

A **member is a `pelanggan` row** (`arsip` flag added). No new table, no second FK: `sales.pelanggan_id` **is** the member link for every sale, nullable for all sales and required when `metode = 'kasbon'` (`sales_kasbon_pelanggan_check` already enforces it, and `kasbons.pelanggan_id` carries the same value).

- The register sends `pelangganId` (nullable) on `createSale`; the action maps it to `sales.pelanggan_id`. There is no `member_id` column — do not add one.
- Kasir: a `Member` picker in the cart header — search nama/telepon, "Tanpa member" default, inline "Tambah member" (nama + telepon) via `addCustomer`. Selecting a member shows nama + telepon in the cart and on the receipt.
- Receipt panel (after a sale) and `/transaksi/[id]` get three delivery actions: **Cetak** (`window.print()` of `/struk/[id]?auto=1`), **Bluetooth** (Web Bluetooth ESC/POS, 58/80mm), **Kirim WA** (`https://wa.me/62…?text=…`; disabled with hint when the member has no telepon).
- `lib/receipt.ts` (pure, client-safe): `receiptText(sale, settings)`, `waHref(telepon, text)`, `normalizePhone` (08… → 628…), `buildEscPos(sale, settings, {lebar})` returning `Uint8Array` — ESC/POS: init, center, bold shop header, address/phone, separator, item lines (`nama`, `qty x harga` + right-aligned subtotal), totals (subtotal, diskon, PPN, total, metode, dibayar, kembalian), footer, feed 3, cut. No dependency.
- Web Bluetooth: `navigator.bluetooth.requestDevice({ filters: [{ services: [0x18f0] }] })` then characteristic `0x2af1`; write in ≤100-byte chunks; friendly errors for unsupported browser, user cancel, and printer-not-found. Always keep browser print as the fallback. `app_settings.struk_lebar` (`'58'|'80'`, default `'80'`) drives ESC/POS width.
- `/member` page: table (nama, telepon, kunjungan, total belanja, terakhir belanja, status) + search + add/edit sheet + archive; row action filters transactions by member. The `Member` nav item is added by the lead during integration, not by a ticket.
- The inline `Icon` set grows to 26 symbols to include `users` (member nav) and `printer`/`bluetooth`/`whatsapp` reuse `send`/`share` if a dedicated glyph is not worth it; cap is 26, not 24.
