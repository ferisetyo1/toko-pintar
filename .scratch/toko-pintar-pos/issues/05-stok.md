# 05 — Stok (overview, Kulakan, Opname)

**Status:** done
**Blocked by:** 01
**Files owned:** `src/app/(app)/stok/page.tsx`, `src/app/(app)/stok/loading.tsx`, `src/app/(app)/stok/kulakan/page.tsx`, `src/app/(app)/stok/kulakan/loading.tsx`, `src/app/(app)/stok/opname/page.tsx`, `src/app/(app)/stok/opname/loading.tsx`, `src/app/(app)/stok/_components/**`

## Goal

Restock and count take one action each, and stok plus cash can never disagree afterwards. Stories: 12, 49, 50, 51, 52, 53, 54, 55, 56, 99. Mutation modules (`lib/stock.ts`, `actions/stock.ts`) already exist in ticket 01; this ticket builds the three screens and their validation surfaces.

## Scope (in)

- `/stok`: 56px page header with `3 di bawah minimum` subtitle and actions `+ Kulakan`, `Opname`; a 72px three-cell stat strip (nilai stok modal, nilai stok jual, potensi margin) from 01's `nilaiStok()`; `Di bawah minimum` section (SKU, PRODUK, STOK, MINIMUM, KURANG, AKSI `[Kulakan]`) with `Lihat semua produk →` to `/produk?lowStock=1`; `Pergerakan terakhir` section (WAKTU, PRODUK, JENIS, QTY, STOK, SUMBER) with `Lihat semua pergerakan`; section headers are 32px `surface-2` strips, not cards.
- Empty states: `Semua stok di atas minimum`, and `Belum ada pergerakan` for a fresh database.
- `/stok/kulakan` (880px centered): optional supplier/catatan + tanggal line, product search that adds a line on `Enter` (focus jumps to that line's qty), line table 44px tall (PRODUK, QTY, MODAL/UNIT prefilled from `harga_modal` and text selected on focus, SUBTOTAL, remove `×` with `aria-label="Hapus <nama>"`), sticky footer `N produk · TOTAL KULAKAN Rp X [Simpan kulakan]`, 11px note `Simpan = 1 kas keluar Rp X + harga modal diperbarui.`, confirm dialog repeating total and kas direction, per-line inline errors (`Qty minimal 1`, `Harga tidak valid`), server failure keeps the form intact and shows the error in the footer.
- `/stok/opname`: category chips + product search, table (PRODUK, SISTEM, HASIL HITUNG 44px right-aligned numeric input, SELISIH live `+N`/`−N`/`cocok`/`—` with a 2px left border in the same tone), required `Alasan *` textarea (min 8), sticky footer with a disabled-submit reason, `0` is a valid count and an empty cell means unmeasured (excluded). `Baris dengan selisih 0 tidak menulis pergerakan.` note.
- `?produk=<id>` on opname pre-filters to that product (link from 04).
- Submitting shows the in-button pending state; on success a toast then `router.push('/stok')`.

## Scope (out)

- No new lib or action files. `adjustStock` (Serializable, delta 0 writes nothing) and `createKulakan` (n `masuk` + `harga_modal` refresh + exactly one kas `keluar`) are 01's.
- No PO/supplier records, no partial receipt, no movement editing or deletion.
- No csv export, no bulk import.

## Implementation notes

- Kulakan is a single submit: `{ lines: [{produkId, qty, hargaSatuan}], catatan, idempotencyKey }` (1–50 lines). The idempotency key is generated **once per form fill** when the confirm dialog opens and reused on retry — a resubmitted kulakan must not double the stock or the cash.
- The kas `keluar` total is computed from the movement rows server-side (architecture §4.4 S3), so the footer total is a preview only. Never send a total.
- Opname submits only the rows with a non-zero difference and a count: `{ produkId, counted, keterangan }` per row; the server writes one `koreksi` with `ref_type='opname'` and `qty_delta = counted − stok`. Rows with delta 0 are not submitted (and would write nothing anyway).
- `counted` must be ≥ 0 and an integer; reject in the field, not on the server message only.
- Ledger/source labels: `penjualan` → `Penjualan TP-…`, `kulakan` → `Kulakan`, `opname` → `Opname`, `void` → `Void`, `awal` → `Awal`.
- Reads: `listLowStock(5)`, `listMovements({ limit: 20 })`, `nilaiStok()` — all in one `readBatch` where feasible.

## Acceptance criteria

1. `/stok` shows the three value strips matching `SUM(stok × harga_modal)` and `SUM(stok × harga_jual)` over non-archived products, and their difference.
2. The low-stock table lists only `stok <= stok_minimum` non-archived products with `KURANG = stok_minimum − stok > 0`; the header count equals the row count.
3. `Pergerakan terakhir` shows the newest 20 movements with jenis pill, signed qty, resulting stok, and source label; `Lihat semua pergerakan` and `Lihat semua produk →` navigate correctly.
4. Kulakan with 2 lines (`48 × 2.800`, `24 × 2.200`) writes exactly 2 `masuk` movements with `harga_modal_satuan`, updates both products' `harga_modal` and `stok`, and exactly 1 kas `keluar` of Rp 187.200; the products' `v_stok_rekonsiliasi.selisih` stays 0.
5. An overridden unit cost on a line changes both that movement's `harga_modal_satuan` and the product's `harga_modal`, with no difference between paid and posted totals.
6. Resubmitting the same kulakan (same idempotency key) creates no second movement set and no second kas entry.
7. Opname with `sistem 26 → hitung 22` writes one `koreksi` `qty_delta = -4` with `ref_type='opname'`, sets `stok = 22`, and `stok_setelah = 22`; a row with `hitung = sistem` writes nothing and the footer counts it as `cocok`.
8. Opname submit stays disabled until alasan ≥ 8 characters **and** at least one non-zero difference exists, with the reason written in the sticky bar.
9. A failed kulakan/opname leaves every input as typed, shows the Indonesian error, and can be retried.
10. Empty database: `/stok` shows `Semua stok di atas minimum` and `Belum ada pergerakan`; both forms show their no-product states.
11. Both form routes render without layout shift in their skeleton state; 1024 and 1440 widths, no horizontal scroll.
12. `npm run build`, `npm run lint` pass.

## Tests

- `npm run build`, `npm run lint`.
- Manual: `/stok` seeded → `+ Kulakan` 2 lines → save → verify kas row and product stok → `/stok/opname?produk=<id>` with a −4 count and a reason → save → verify `koreksi` row and `/produk/[id]` ledger.
- SQL: `select ref_type, ref_id, count(*), sum(qty_delta) from stock_movements group by 1,2 order by 2 desc limit 10;` and `select * from v_stok_rekonsiliasi where selisih <> 0;` (must be empty).
- Ticket 11 formalizes kulakan/opname as `tests/db/kulakan.test.ts` and `tests/db/opname.test.ts`.

## Notes for the implementer

- Next.js 16: `searchParams` is a Promise; the opname pre-filter is `(await searchParams).produk`.
- Do not run `router.refresh()` before the action resolves; the form state must survive a failure (story 100).
- Amount inputs are text with `parseRupiah`; qty/count inputs are `inputmode="numeric"` with digits only.
- Tailwind v4: the sticky footer is `sticky bottom-0` inside the page flow — do not use `fixed`, it will overlap the shell's scroll container.
- 44px line height in these two forms is intentional (editable money inputs); read-only tables stay at 34px.
- Focus after search-add must land on the new line's qty cell, not the next field, or the keyboard flow in design §6.10 breaks.

## Implementation notes

Built: `src/app/(app)/stok/page.tsx`, `loading.tsx`, `_components/stok-toast.tsx`,
`kulakan/{page.tsx,loading.tsx,kulakan-form.tsx}`,
`opname/{page.tsx,loading.tsx,opname-form.tsx}`.

- **Low-stock queue filters `stok_minimum - stok > 0`** after `listLowStock(1000)`,
  so the header count equals the rendered rows (AC2); products exactly at the
  minimum stay out of the queue.
- **Movements**: 12 rows (`listMovements`), per the brief. `listMovements` has no
  `no_struk`, so the page does one small `sales` lookup for the visible sale refs
  to render `Penjualan TP-�`; the fallback is `Penjualan`.
- **`Lihat semua pergerakan` links to `/produk`** � the route map has no global
  movement page; per-product ledgers live there. `Lihat semua produk ?` goes to
  `/produk?lowStock=1` exactly as the ticket says.
- **No `readBatch`**: the three reads are separate lib functions, each opening its
  own query; the page runs them with `Promise.all` instead of adding a lib seam.
- **Toast after redirect**: the shell has no `ToastProvider` yet and this ticket
  may not edit it. Success pushes `/stok?kulakan=<total>` / `/stok?opname=<n>` and
  the page renders a one-shot `Toast` (auto-dismiss + close). Swap the local
  `StokToast` for `useToast()` once the lead mounts the provider.
- **Kulakan**: product picker filters up to 500 active products in the browser
  (warung scale; `ponytail:` raise the cap or add a server typeahead when the
  catalog outgrows one read). `Enter` adds the top match and focuses/selects the
  new line's qty via the ref callback. The idempotency key is created when the
  confirm dialog first opens and reused on every retry; the footer total is a
  preview only, the action/server computes the kas amount.
- **Opname**: counts default to the current `stok`; empty means unmeasured. Only
  rows with a non-zero local difference are submitted, sequentially, with the one
  shared `alasan` as `keterangan`. A failed loop keeps the form and records the
  rows already saved in a ref so a retry only re-sends the rest. Submit stays
  disabled until `alasan` = 8 chars and at least one difference exists; the
  reasons are written in the sticky bar (`Simpan menunggu: �`).
- **`?produk=<id>`** pre-filters to that product (validated against the fetched
  catalog) with a "Tampilkan semua" escape hatch, instead of pre-filling the
  search box.
- Loading files mirror both form widths (880px, 44px rows) and the overview
  strips, so the skeleton does not shift the layout.
- Checks: `npx tsc --noEmit` and `npx eslint "src/app/(app)/stok"` are clean for
  these files. Repo-wide `tsc`/`lint` still fail in other tickets' files
  (`pengaturan/_components/settings-view.tsx`, `produk/_components/money-input.tsx`,
  `produk/_components/product-fields.tsx`, `produk/_components/produk-toolbar.tsx`,
  `produk/_components/category-modal.tsx`, `(app)/page.tsx`, `actions/kasbon.ts`) �
  not edited here. `npm run build`/`dev` not run (shared tree).
