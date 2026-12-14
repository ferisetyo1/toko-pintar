# Spec: toko-pintar-pos

**Status:** ready-for-agent
**Source:** .scratch/toko-pintar-pos/discovery.md

## Problem Statement

Warung and small-shop owners in Indonesia keep their books in a notebook. Sales,
kulakan, kasbon, and daily cash are written by hand and reconciled at night, if
at all. The consequences are concrete: recorded stok drifts from physical stok
until an item "disappears", laba is guessed instead of known, and a customer's
kasbon lives in the owner's memory until it is forgotten entirely.

The owner has ~100–800 SKUs, one or two staff, and a counter device — usually a
cheap laptop or a tablet. Existing tools split the job badly: bookkeeping apps
are phone-first forms that are slow to operate at a counter, and cashier apps
record sales without a real stock ledger or a kas book. Nobody offers both in one
screen-speed package. The owner also cannot answer, at closing time, three
questions that should take ten seconds: how much did I sell and earn today, what
cash should be in the drawer, and who still owes me money.

## Solution

**Toko Pintar**: a single-tenant web app — one Toko per deployment — that pairs a
keyboard/touch-fast **Kasir** register with a dense back office sharing one
design system.

- **Kasir** — search-first product grid with category tabs and barcode/SKU entry,
  live cart pinned right, sticky pay bar. Pembayaran tunai/QRIS/transfer/debit;
  quick-tender buttons and kembalian. A completed Transaksi writes one stock
  `keluar` pergerakan stok per line, freezes HPP on each line, writes one kas
  `masuk` entry, and renders a printable struk.
- **Produk & stok** — product CRUD, append-only pergerakan stok, low-stock
  badges, Opname (koreksi) adjustment, Kulakan (stok masuk + kas keluar in one
  form).
- **Transaksi** — filterable list, detail, struk reprint, void that reverses both
  stok and kas with a required reason.
- **Kas** — cash book with running balance, manual masuk/keluar with categories,
  daily close.
- **Kasbon** — named Pelanggan debts from a sale or manual entry, partial
  payments, outstanding per customer.
- **Laporan** — omzet/HPP/laba per day-week-month, top Produk, payment-method
  split, kas balance, stok value.
- **Dashboard** — today's omzet, transactions, laba, low stok, kas balance,
  7-day sparkline, recent sales.

Stock is always explainable: the ledger is canonical, every count change is a
Pergerakan stok. Payments are recorded, not processed — no gateway, no merchant
onboarding.

## User Stories

### Akses dan sesi

1. As a pemilik, I want a first-run setup screen, so that the Toko has a name and a PIN before anyone can use the app.
2. As a pemilik, I want the first-run setup to be reachable only while no PIN exists, so that a stranger cannot claim an already-configured shop.
3. As a kasir, I want to log in with a 4–6 digit PIN, so that starting a shift at the counter takes seconds.
4. As a kasir, I want the PIN field focused and submittable with Enter, so that login works with a numeric keypad alone.
5. As a pemilik, I want repeated wrong PIN attempts to be throttled, so that a shared counter device cannot be brute-forced.
6. As a kasir, I want my session to survive a reload and a closed tab for a normal shift, so that I do not retype the PIN mid-queue.
7. As a kasir, I want an explicit logout, so that the next person cannot operate under my session.
8. As a pemilik, I want to change the PIN by entering the current PIN first, so that staff turnover cannot lock me out.
9. As any user, I want every app route to redirect to login when unauthenticated, so that no data is readable without the PIN.

### Dashboard

10. As a pemilik, I want today's omzet on the dashboard, so that I know takings without opening Laporan.
11. As a pemilik, I want today's transaction count and today's laba (omzet − HPP), so that a strong day and a busy-but-thin day look different.
12. As a pemilik, I want the count and a short list of Produk below their stok minimum, so that I restock before a best seller runs out.
13. As a pemilik, I want the current kas balance on the dashboard, so that it matches what I expect in the drawer.
14. As a pemilik, I want a 7-day omzet sparkline, so that I see a trend without building a report.
15. As a pemilik, I want the last few Transaksi with reprint and detail shortcuts, so that the sale from two minutes ago is one click away.
16. As a pemilik, I want total outstanding Kasbon on the dashboard, so that forgotten debt is visible every day.

### Kasir

17. As a kasir, I want product search that matches nama or SKU and is focused on load, so that I can add an item without touching the mouse.
18. As a kasir, I want category tabs above the product grid, so that I can browse a small category when search is slower than looking.
19. As a kasir, I want scanning a barcode or typing a SKU and pressing Enter to add that Produk and clear the field, so that a scanner works like a keyboard.
20. As a kasir, I want to click or tap a product tile to add one unit, so that touch on a tablet is as fast as keys.
21. As a kasir, I want adding a Produk that is already in the cart to increase its quantity on the same line, so that the cart stays short.
22. As a kasir, I want +/− and remove controls on each cart line, so that a mis-tap is recoverable in one action.
23. As a kasir, I want to see each line subtotal, the item count, and the running total, so that I can quote a price mid-scan.
24. As a kasir, I want to apply a nominal discount to the whole sale, so that rounding down for a regular is possible at the counter.
25. As a kasir, I want the discount to be rejected above the subtotal, so that a sale cannot go negative by accident.
26. As a kasir, I want a keyboard path for search, discount, and pay, so that a full cash sale never needs the mouse.
27. As a kasir, I want the pay button to open a payment modal with method tabs (tunai, QRIS, transfer, debit), so that the method is recorded correctly.
28. As a kasir, I want quick-tender buttons (uang pas, 20.000, 50.000, 100.000) plus a free-text tender field, so that most cash sales take one tap.
29. As a kasir, I want kembalian computed and shown live as I type the tender, so that I hand back the right note.
30. As a kasir, I want the sale to be blocked while a tunai tender is below the total, so that an underpayment cannot be recorded.
31. As a kasir, I want non-cash methods to skip tender and kembalian, so that QRIS does not ask for change.
32. As a kasir, I want the sale to post only once even if I double-click or the network retries, so that stock and kas are never double-counted.
33. As a kasir, I want a Produk with zero stok to be blocked by default with a clear message, so that stock does not silently go negative.
34. As a pemilik, I want to allow sales below zero stok as a setting, so that a shop that counts stock lazily is not stopped at the counter.
35. As a kasir, I want to attach an optional Pelanggan and take the sale as Kasbon with an optional down payment, so that a regular who is short today is recorded, not remembered.
36. As a kasir, I want the struk to appear print-ready immediately after the sale, so that I can hand it over without navigating.
37. As a kasir, I want the struk to show no_struk, date/time, line items with qty and price, discount, tax only when enabled, total, method, tender, and kembalian, so that it is a valid proof of purchase.
38. As a kasir, I want the struk footer to come from Pengaturan, so that I can print "terima kasih" and a phone number.
39. As a kasir, I want the cart to reset after a completed sale and focus to return to search, so that the next customer starts clean.
40. As a kasir, I want the register to keep the product grid and the cart in fixed regions that do not reflow as the cart grows, so that nothing jumps under my finger.

### Produk dan stok

41. As a pemilik, I want a dense product table with search, category filter, and a low-stok filter, so that I can find and fix an item in seconds.
42. As a pemilik, I want to create a Produk with SKU/barcode, nama, kategori, satuan, harga_jual, harga_modal, and stok minimum, so that the register can sell it.
43. As a pemilik, I want an optional initial stok on creation to be booked as a `masuk` movement, so that the ledger explains the opening count.
44. As a pemilik, I want duplicate SKUs rejected with a clear message, so that barcode scanning is unambiguous.
45. As a pemilik, I want to edit a Produk's nama, kategori, satuan, and prices, so that a price rise does not require a new item.
46. As a pemilik, I want a price change to leave past Transaksi untouched, so that yesterday's struk and HPP stay correct.
47. As a pemilik, I want to archive a Produk instead of deleting it, so that historical sale lines still resolve.
48. As a pemilik, I want archived Produk hidden from the register but still visible in history, so that the grid stays clean.
49. As a pemilik, I want a low-stok badge on rows and tiles, so that restocking needs no report.
50. As a pemilik, I want a Produk's pergerakan stok history with date, jenis, qty, resulting stok, and source, so that every count is explainable.
51. As a pemilik, I want to record an Opname by entering the counted quantity, so that the system books the difference as a `koreksi` instead of me editing stok.
52. As a pemilik, I want an Opname to require a short reason, so that shrink and miscounts are distinguishable later.
53. As a pemilik, I want a Kulakan form to take several Produk lines with qty and unit cost, so that one supplier trip is one action.
54. As a pemilik, I want a Kulakan to write one `masuk` movement per line and exactly one kas `keluar` for the total, so that stok and cash never disagree.
55. As a pemilik, I want a Kulakan to update each Produk's harga_modal to the last paid unit cost, so that the next sale's HPP is current.
56. As a pemilik, I want to override the harga_modal per Kulakan line, so that a shared or discounted purchase does not poison HPP.
57. As a pemilik, I want to manage categories (add, rename, reorder, remove when empty), so that the register tabs match how I think about my shelves.

### Transaksi

58. As a pemilik, I want a Transaksi list with date range, method, and no_struk filters, so that I can find one sale among hundreds.
59. As a pemilik, I want each row to show no_struk, time, item count, total, method, and status, so that the list is scannable.
60. As a pemilik, I want a Transaksi detail with line items, frozen HPP, discount, tax, tender, kembalian, kasir, and the linked kas entry, so that a disputed total can be traced.
61. As a pemilik, I want to reprint a struk from the detail view, so that a customer who lost theirs is served.
62. As a pemilik, I want to void a Transaksi with a required reason, so that a wrong sale is corrected without editing history.
63. As a pemilik, I want a void to return each line's qty to stok and post a kas `keluar` for the amount received, so that stok and cash match reality again.
64. As a pemilik, I want a voided Transaksi marked and excluded from omzet, laba, and kas totals, so that reports stay truthful.
65. As a pemilik, I want voiding blocked when its Kasbon already has payments, so that debt records cannot be contradicted.
66. As a pemilik, I want the void reason and time recorded on the Transaksi, so that an audit trail exists beyond the kas book.

### Kas

67. As a pemilik, I want the kas book as a dated list with a running balance after each entry, so that any date's expected drawer can be read directly.
68. As a pemilik, I want each entry to show direction, category, amount, and its source (penjualan, kulakan, kasbon, manual, void), so that cash provenance is visible.
69. As a pemilik, I want to record a manual kas masuk or keluar with a category and note, so that non-sale cash (owner top-up, electricity, snacks) is captured.
70. As a pemilik, I want manual entries to be immutable and corrected by an opposite entry, so that the cash book stays append-only and auditable.
71. As a pemilik, I want to filter kas by date range, direction, and category, so that I can total one expense type.
72. As a pemilik, I want a daily close that shows recorded balance, lets me enter the counted cash, and stores the difference, so that a short drawer is caught the same night.
73. As a pemilik, I want only one close per business date, so that re-closing cannot erase a recorded discrepancy.
74. As a pemilik, I want the kas balance on Dashboard, Kas, and Laporan to be the same number for the same moment, so that I stop reconciling three screens by hand.

### Kasbon

75. As a pemilik, I want to create a Kasbon from a Transaksi taken as Kasbon with a down payment, so that a partial cash payment and a debt are one action.
76. As a pemilik, I want to create a manual Kasbon for a named Pelanggan with an amount and note, so that an old notebook debt can be entered.
77. As a pemilik, I want a Kasbon to require a Pelanggan, so that debt is never orphaned.
78. As a pemilik, I want outstanding Kasbon grouped per Pelanggan with the oldest first, so that collection calls are ordered.
79. As a pemilik, I want to record a partial Kasbon payment, so that a customer paying half today is tracked.
80. As a pemilik, I want a Kasbon payment to post a kas `masuk`, so that money collected reaches the cash book automatically.
81. As a pemilik, I want a Kasbon to flip to lunas at zero sisa, so that the outstanding list stays clean.
82. As a pemilik, I want to write off a Kasbon with a reason, so that an uncollectible debt leaves the list without inventing cash.
83. As a pemilik, I want a Kasbon's payment history, so that a disputed balance can be shown to the customer.
84. As a pemilik, I want a Pelanggan directory with nama, telepon, and total outstanding, so that the phone number is where the debt is.

### Laporan

85. As a pemilik, I want omzet, HPP, and laba over a chosen day/week/month range, so that profit is known rather than guessed.
86. As a pemilik, I want a per-day breakdown for the chosen range, so that a bad Tuesday is visible.
87. As a pemilik, I want top Produk by quantity and by revenue, so that I know what to keep in stock.
88. As a pemilik, I want the payment-method split (tunai/QRIS/transfer/debit/kasbon), so that I know how much cash actually moved.
89. As a pemilik, I want stok value at harga_modal and at harga_jual, so that I know capital tied up and potential margin.
90. As a pemilik, I want a kas movement summary for the same range, so that Laporan and Kas agree for the same dates.
91. As a pemilik, I want voided Transaksi excluded from every Laporan figure, so that a corrected sale is not counted twice.

### Pengaturan

92. As a pemilik, I want to edit the Toko profile (nama, alamat, telepon), so that the struk identifies my shop.
93. As a pemilik, I want tax (PPN) disabled by default with an optional percentage, so that shops that need it can turn it on and others are not taxed by accident.
94. As a pemilik, I want the struk footer text editable, so that I can add a thank-you line and a WhatsApp number.
95. As a pemilik, I want to toggle whether sales may go below zero stok, so that the register matches how strictly I count.
96. As a pemilik, I want every setting change to take effect on the next sale, so that I do not need to restart anything.

### Lintas-layar

97. As a kasir, I want rupiah amounts formatted as `Rp 12.500` and quantities as plain integers, so that numbers read like Indonesian money.
98. As a kasir, I want the register usable at 1280×800 laptop and 1024×768 tablet widths without horizontal scrolling, so that the counter device does not dictate the app.
99. As a kasir, I want every list to have an empty state and every action an error message in Indonesian, so that a failure never looks like a frozen screen.
100. As any user, I want a slow or failed mutation to leave the screen in its prior state with a retry, so that a dropped connection cannot produce a half-recorded sale.

## Implementation Decisions

No ADRs exist in `docs/adr/` yet. The frozen decisions below (Neon + raw SQL,
PIN session auth) are recorded here as the single source until `/architecture`
publishes them as ADRs 0001 and 0002; nothing here should be re-litigated at that
stage.

### Runtime and data access

- **Stack:** Next.js 16.5.1 App Router, React 19.3, TypeScript strict, Tailwind 4
  (Turbopack CSS loader already wired in `next.config.ts`), Node 22.
- **Database:** Neon Postgres provisioned through the Vercel Marketplace, one
  branch per environment (production, preview, dev). Connection via
  `@neondatabase/serverless` only. **No ORM, no query builder** — tagged-template
  raw SQL in a single data-access module that owns the `neon()` client and
  exposes typed query functions. Every multi-statement write goes through one
  transaction (`sql.transaction` / explicit `BEGIN … COMMIT … ROLLBACK`); no
  mutation is allowed to run as loose statements.
- **New dependencies:** none beyond `@neondatabase/serverless`, which is already
  installed. IDs come from `crypto.randomUUID()` (server-side, `text` primary
  keys). PIN hashing uses `crypto.scrypt` (`node:crypto`). Validation is
  hand-written per mutation — no schema library. Lazy alternative if validation
  grows past ~10 mutations: add `zod` once, at the boundary only.
- **Mutations** are Next.js server actions; **reads** are server components for
  first paint and a server action (or route handler) for filter-driven reloads.
  The register cart is client state; nothing about the cart is persisted
  server-side until checkout.
- **Auth guard** sits at the framework's request-interception layer for the app
  route group, not in each page. Route naming and the exact interception file are
  `/architecture`'s call.

### Auth, tenancy, settings

- **Single tenant, single PIN.** One `app_settings` row is the shop. There is no
  `toko_id` on any table — a second shop is a second deployment. Migrating data
  between shops is out of scope.
- **PIN:** 4–6 digits, stored as `scrypt` (`N=16384, r=8, p=1`, 16-byte salt), in
  the shape `scrypt$N$r$p$<salt-b64>$<hash-b64>`. Verification uses
  `timingSafeEqual`. Changing the PIN requires the current PIN and a
  confirmation entry.
- **Session:** signed cookie `tp_session` = `base64url(payload).base64url(hmac)`
  with HMAC-SHA256 over the payload using `AUTH_SECRET` from env (32+ bytes,
  required — the app refuses to boot without it). Payload
  `{ v: 1, iat, exp, actor }`, `exp = iat + 12h`, `HttpOnly`, `SameSite=Lax`,
  `Secure` outside dev, `Path=/`. No server-side session table, no refresh
  rotation; a reload keeps the cookie, expiry is absolute.
- **Throttle:** wrong-PIN counter per client IP, 5 failures per 10 minutes, in
  memory in the server process. Ceiling: resets on redeploy and is per instance;
  upgrade path is a `pin_attempts` table if the app ever runs multi-instance.
- **Actor:** because there is one PIN, `actor` is the fixed string `pemilik`
  written into `sales.kasir` and void/close audit fields. The columns exist so
  multi-staff PINs (open question 9) need no migration.
- **First run:** if the `app_settings` row is absent, every route except the setup
  screen redirects there; setup is a one-shot form (nama_toko, PIN, confirm).
  Once the row exists, setup returns 404.

### Representation rules

- **Money:** integer rupiah everywhere. Columns are `integer` (per-value ceiling
  Rp 2.147.483.647 — far above any warung transaction); every aggregate sum in
  SQL is cast to `bigint` and serialized as a string, then parsed once at the UI
  boundary. No `float`, no `numeric` for money, no decimal strings stored.
- **Quantities:** `integer` units. `satuan` is a display label only (`pcs`, `bks`,
  `dus`). Fractional sales by weight are out of scope (open question 1).
- **Time:** all `created_at` are `timestamptz` (UTC). Every business record that
  is bucketed by day also carries `tanggal date` — the shop-local business date
  computed server-side from `app_settings.zona_waktu` (default `Asia/Jakarta`) at
  write time. Reports and daily close group by `tanggal`, never by casting a
  timestamptz. This is the only place a timezone is applied.
- **Percentages** (`ppn_persen`) are integers 0–100.

### Schema

Eleven tables plus one counter table and one reconciliation view. Names in
Indonesian, matching `GLOSSARY.md`; infrastructure identifiers stay English.

| Table | Columns (abridged) |
| ----- | ------------------ |
| `app_settings` | `id text pk` (single row, `'toko'`), `nama_toko`, `alamat`, `telepon`, `pin_hash`, `ppn_aktif boolean default false`, `ppn_persen integer default 0`, `struk_footer`, `izinkan_stok_minus boolean default false`, `zona_waktu text default 'Asia/Jakarta'`, `created_at`, `updated_at` |
| `categories` | `id text pk`, `nama text unique`, `urutan integer`, `created_at` |
| `products` | `id text pk`, `sku text unique not null` (doubles as barcode), `nama`, `kategori_id text null → categories`, `satuan text default 'pcs'`, `harga_jual integer not null`, `harga_modal integer not null default 0`, `stok integer not null default 0` (denormalized cache — see below), `stok_minimum integer default 0`, `arsip boolean default false`, `created_at`, `updated_at` |
| `stock_movements` | `id text pk`, `produk_id → products`, `jenis text check in ('masuk','keluar','koreksi')`, `qty_delta integer not null` (signed; `masuk` > 0, `keluar` < 0, `koreksi` any non-zero), `stok_setelah integer not null` (count after this movement, for explainability), `harga_modal_satuan integer null` (`masuk` only), `ref_type text` (`'penjualan'`,`'kulakan'`,`'opname'`,`'void'`,`'awal'`), `ref_id text null`, `keterangan text`, `created_at timestamptz` |
| `sales` | `id text pk`, `no_struk text unique`, `idempotency_key text unique`, `tanggal date`, `created_at timestamptz`, `subtotal integer`, `diskon integer default 0`, `ppn_persen integer default 0`, `ppn_nominal integer default 0`, `total integer`, `metode text check in ('tunai','qris','transfer','debit','kasbon')`, `dibayar integer` (cash actually received at sale time), `kembalian integer default 0`, `pelanggan_id text null → pelanggan`, `kasir text`, `catatan text`, `status text check in ('selesai','void')`, `void_alasan text null`, `void_at timestamptz null` |
| `sale_lines` | `id text pk`, `sale_id → sales`, `produk_id → products`, `nama_produk text` (snapshot), `sku text` (snapshot), `qty integer`, `harga_jual integer` (snapshot), `harga_modal integer` (frozen HPP), `subtotal integer` |
| `kas_entries` | `id text pk`, `tanggal date`, `created_at timestamptz`, `arah text check in ('masuk','keluar')`, `kategori text`, `nominal integer check > 0`, `ref_type text` (`'penjualan'`,`'kulakan'`,`'kasbon'`,`'kasbon_pelunasan'`,`'void'`,`'manual'`), `ref_id text null`, `keterangan text` |
| `kasbons` | `id text pk`, `pelanggan_id → pelanggan`, `sale_id text null → sales`, `nominal_awal integer`, `sisa integer`, `status text check in ('aktif','lunas','dihapuskan')`, `jatuh_tempo date null`, `keterangan text`, `created_at timestamptz` |
| `kasbon_payments` | `id text pk`, `kasbon_id → kasbons`, `nominal integer`, `tanggal date`, `kas_entry_id text → kas_entries`, `created_at timestamptz` |
| `kas_closures` | `id text pk`, `tanggal date unique`, `saldo_tercatat integer`, `saldo_fisik integer`, `selisih integer`, `catatan text`, `created_at timestamptz` |
| `pelanggan` | `id text pk`, `nama text not null`, `telepon text null`, `catatan text`, `created_at` |
| `doc_counters` | `kunci text pk` (e.g. `struk:2026-12-14`), `nilai integer not null` |

Indexes the queries require: `sales(tanggal, status)`, `sales(no_struk)`,
`sale_lines(sale_id)`, `sale_lines(produk_id)`,
`stock_movements(produk_id, created_at desc)`,
`kas_entries(tanggal, arah)`, `kas_entries(ref_type, ref_id)`,
`kasbons(pelanggan_id, status)`, `kasbon_payments(kasbon_id)`,
`products(sku)` unique, `products(arsip, kategori_id)`. The low-stok filter is a
plain scan at 800 rows — acceptable now, and a partial index is a later change
if the table grows.

### Stok: denormalized but ledger-driven (the decision)

`products.stok` **is** a denormalized cache. `stock_movements` **is** canonical.

- `products.stok` is written **only** inside the same transaction that inserts
  the movement, as `stok = stok + qty_delta`, and the resulting value is copied
  into `stock_movements.stok_setelah`. No code path updates `products.stok`
  without inserting a movement; no UI exposes a stok field.
- Rationale: the register reads the grid at 800 rows and must not aggregate per
  row on every keystroke; a cached column keeps the read a single `SELECT`.
- Integrity check available at any time: `v_stok_rekonsiliasi` (`produk_id`,
  `stok_cache`, `stok_ledger = SUM(qty_delta)`, `selisih`) — the Laporan stok
  screen surfaces any nonzero difference, and there is exactly one repair path (a
  `koreksi` movement), never a direct `UPDATE products.stok`.
- Negative stok: the cache may go negative only when
  `app_settings.izinkan_stok_minus` is true; otherwise checkout rejects the line
  with a per-line error. A `koreksi` may always set a count of 0 or more.

### Sale flow (checkout transaction)

One transaction, this order, any failure rolls everything back:

1. Verify the session and re-read `app_settings` (tax, negative-stok flag).
2. Validate the payload: non-empty lines, `qty ≥ 1`, Produk exists and is not
   archived, discount `0 ≤ diskon ≤ subtotal`, metode in the allowed set,
   `dibayar` consistent with metode (`tunai`: `≥ total`; others: `= total`;
   `kasbon`: `0 ≤ dibayar ≤ total` with `pelanggan_id` present).
3. Re-read each Produk's `harga_jual`, `harga_modal`, `stok` **from the database
   inside the transaction** — client-sent prices are ignored beyond line identity
   and qty.
4. Compute with the pure totals module: `subtotal = Σ round(harga_jual × qty)`,
   `ppn_nominal = ppn_aktif ? round((subtotal − diskon) × ppn_persen / 100) : 0`,
   `total = subtotal − diskon + ppn_nominal`, `kembalian = metode === 'tunai' ?
   dibayar − total : 0`.
5. Reserve `no_struk`: `UPDATE doc_counters SET nilai = nilai + 1 WHERE kunci =
   'struk:' || tanggal RETURNING nilai`, inserting the row at 1 when absent.
   Format `INV-YYYYMMDD-NNNN`, zero-padded to 4. This is the only sequence
   allocation, so reprints and voids never reuse a number.
6. Insert `sales`, then one `sale_lines` row per line with `nama_produk`, `sku`,
   `harga_jual`, `harga_modal` snapshotted (HPP frozen here, forever).
7. Per line: insert one `stock_movements` row `jenis='keluar'`, `qty_delta =
   -qty`, `ref_type='penjualan'`, `ref_id = sales.id`, and update the product
   cache in the same statement batch.
8. Insert exactly one `kas_entries` row when `dibayar > 0`: `arah='masuk'`,
   `kategori = metode`, `nominal = dibayar`, `ref_type='penjualan'`,
   `ref_id = sales.id`. A `kasbon` sale with no down payment writes no kas row
   (nothing entered the drawer). This is the one deliberate refinement of
   "every sale writes a kas masuk entry": recording cash that was never received
   would corrupt the drawer count.
9. If `metode='kasbon'`: insert `kasbons` with `nominal_awal = total`,
   `sisa = total − dibayar`.
10. Return `saleId`, `no_struk`, `total`, `kembalian`, and the struk view model.

**Idempotency:** the checkout payload carries a client-generated
`idempotency_key` (UUID), unique on `sales`; a retry or double-click reusing the
key returns the already-committed sale instead of writing a second one.

**HPP:** `Σ sale_lines.harga_modal × qty` for the period, never recomputed from
current product cost. Laba = `Σ total − Σ HPP` over non-void sales.

### Void

One transaction: reject when `sales.status='void'`, or when a linked `kasbons`
row has any `kasbon_payments` (void the Kasbon first / write it off). Then insert
one `stock_movements` row per original line (`jenis='masuk'`, `qty_delta = +qty`,
`ref_type='void'`, `ref_id = sales.id`), update the caches, insert one
`kas_entries` `keluar` for the original `dibayar` (skip when 0), and set
`status='void'`, `void_alasan`, `void_at`. Original lines and movements are never
mutated. Reports filter `status='selesai'`.

### Kas and daily close

- `kas_entries` is append-only: no update, no delete path exists. A wrong manual
  entry is corrected by an opposite entry with `kategori='koreksi_manual'` and a
  note referencing the original id.
- **Running balance is derived, never stored:** `SUM(CASE arah WHEN 'masuk' THEN
  nominal ELSE -nominal END) OVER (ORDER BY tanggal, created_at, id)` from the
  beginning of the ledger (a 5-year shop is tens of thousands of rows). One
  module feeds Dashboard, Kas, and Laporan, so the three screens cannot disagree.
- **Daily close:** `saldo_tercatat` is that derived balance at end of `tanggal`;
  the owner enters `saldo_fisik`; `selisih = saldo_fisik − saldo_tercatat` is
  stored with a note. `UNIQUE(tanggal)` makes close-once a database rule, not app
  code.

### Kulakan and Opname

- **Kulakan** posts, in one transaction: one `stock_movements` `masuk` per line
  with `harga_modal_satuan`, `UPDATE products.harga_modal` to that unit cost, and
  one `kas_entries` `keluar` for `Σ qty × harga_modal_satuan`. A line-level
  override changes both the movement's unit cost and the new `harga_modal`; there
  is no silent difference between paid total and posted total.
- **Opname** posts one `koreksi` movement per Produk with
  `qty_delta = counted − current`, `ref_type='opname'`, and a required
  `keterangan`. A zero difference writes no row.

### Reports

Read-only SQL, all `sales` reads filtered `status='selesai'`:

- omzet/HPP/laba per `tanggal`, grouped into day/week/month in SQL
  (`date_trunc`), HPP from `sale_lines.harga_modal × qty`.
- top Produk by `SUM(qty)` and by `SUM(subtotal)`, top 10.
- method split from `sales.metode`: count and `SUM(total)`.
- stok value: `SUM(products.stok × harga_modal)` and `× harga_jual` over
  non-archived rows.
- kas summary: the derived-balance query, aggregated per `tanggal`.

### UI surfaces and interaction contract

Two layouts sharing one visual system, both desktop-first and tablet-usable:

- **Register:** three regions — search + category tabs + product grid (left,
  scrolls internally), cart (right, fixed ~340–400px, scrolls internally, header
  shows item count), sticky pay bar across the cart bottom (total, discount, Pay).
  Dense responsive tile grid (4–6 columns at laptop width); tile = nama, harga,
  stok badge; no whitespace padding above ~12px; nothing reflows when the cart
  grows. Keyboard: search autofocused, `Enter` with a barcode/SKU matching one
  Produk adds and clears, `F2` focus search, `F4` discount, `F9` pay, `Esc` closes
  the modal.
- **Back office:** one sidebar, dense tables (row height ≤ 40px, sticky header,
  right-aligned numerics, no card-per-row), filters in one inline toolbar,
  server-side pagination at 50 rows, low-noise empty states.
- **Payment modal:** method tabs, tender quick buttons + numeric field, kembalian
  large and immediate, confirm disabled with the reason inline. Non-cash shows
  only the amount received.
- **Struk:** dedicated print route with an 80mm layout, `@media print` hides app
  chrome, `window.print()` on open — print CSS, not PDF, resolving the discovery
  default. 58mm is a CSS width toggle only if it costs nothing (open question 5).
- **Currency formatting:** one shared formatter (`Rp 12.500`, dot thousands, no
  decimals); quantities as bare integers with `satuan`.
- **States:** every mutation returns `{ ok: true, data }` or
  `{ ok: false, error: { code, message, fields? } }`; the client keeps prior state
  on failure and shows an Indonesian message. No optimistic stok or kas writes —
  the server is the only writer.

### Testing seams

Three, and no more:

1. **Pure calculation module** (no DB, no React): sale totals (subtotal, discount
   clamp, PPN, total), kembalian, HPP sum, kas running balance, struk number
   formatting, rupiah formatting. All arithmetic is tested here.
2. **DB mutation seam:** checkout, void, kulakan, opname, kasbon payment, and
   daily close called against a real Neon branch, each inside a transaction that
   is rolled back at the end of the test, asserting rows across every affected
   table (stok cache, ledger, kas, kasbon) rather than return values.
3. **One HTTP smoke test** for the sale flow: PIN login → read a Produk →
   checkout → assert `sales`, one `keluar` movement per line, one kas `masuk`, and
   that the receipt route renders the `no_struk`.

## Testing Decisions

- **Tests assert external behavior.** Calc module: documented numbers in,
  documented numbers out. DB mutations: resulting rows and invariants, never
  helper calls or SQL text. Smoke test: the HTTP response plus the database facts
  after it.
- **Invariants, one test each** — these are the product's promises:
  `Σ qty_delta == products.stok` after any flow; `total == subtotal − diskon +
  ppn_nominal`; one `keluar` per line on sale and one `masuk` per line on void;
  exactly one kas `masuk` per sale with `dibayar > 0`; a voided sale drops out of
  omzet while its ledger rows remain; a duplicate `idempotency_key` yields one
  sale; `kas_closures` rejects a second close of the same `tanggal`; discount
  above subtotal is rejected; a tunai tender below total is rejected; a Kasbon
  payment posts exactly one kas `masuk` and reduces `sisa` by the same amount.
- **Runner:** `node --test` (built into Node 22, native TypeScript stripping) —
  no test framework, no new dependency. The `test` script runs the calc suite and
  the DB suite; DB tests **skip with an explicit message** when `DATABASE_URL` is
  unset, so the arithmetic suite always runs in CI without secrets.
- **DB test isolation:** each DB test opens its own transaction and rolls back.
  No truncation, no shared mutable fixture, no ordering dependency. The branch is
  a dedicated Neon dev/preview branch, never production; CI gets a throwaway
  branch per run.
- **Browser-level check (stage 8, not CI):** one manual drive of the full flow —
  login, scan three items, discount, pay tunai, print, void, re-check kas and
  stok — using the agent's browser tooling against a seeded dev branch.
- **Prior art:** none. The repo is an empty Next scaffold, so this spec sets the
  pattern; later features reuse the same three seams.
- **Not tested:** styling, animation, pixel layout (reviewed visually at stage 8)
  and Neon availability.

## Out of Scope

Explicitly not built, and not to be implied by any screen:

- Real payment gateway, QRIS merchant integration, card terminal integration.
- Offline mode, PWA install, local cache, sync/conflict resolution.
- Multi-outlet or multi-Toko support, cross-shop reporting.
- Supplier records and purchase orders with partial receipt (Kulakan is a
  one-shot stock-in, not a PO lifecycle).
- Customer loyalty points, vouchers, member pricing tiers.
- Barcode label printing, label templates, hardware printer integration beyond
  browser print CSS.
- User roles, permissions, per-staff accounts, and audit beyond the single
  recorded actor.
- Fractional or weight-based quantities (kg, liter) — integer units only.
- CSV/Excel import-export, data migration from another app.
- Multi-currency, non-rupiah formatting.

## Open Questions

1. **Fractional quantity.** `satuan` exists but qty is `integer`. A shop selling
   rice or oil by the kilogram will hit this. Decide at `/architecture`: keep
   integer qty (current), or `numeric(12,3)` with per-line rounding rules?
2. **Discount granularity.** Sale-level nominal discount only. Is per-line
   discount, or percentage discount, needed at the counter?
3. **`harga_modal` after Kulakan.** Chosen: last paid unit cost. The alternative
   is a weighted moving average — more correct, more work. Confirm with the owner
   before `/architecture` locks the Kulakan transaction.
4. **SKU vs barcode.** One unique column doubles as both. If a supplier's
   barcodes collide with handwritten SKUs, a separate `barcode` column
   (many-to-one) is needed.
5. **Receipt width.** 80mm fixed. Is 58mm needed, and would that be a per-device
   setting rather than a global one?
6. **PPN base and rounding.** Assumed base `(subtotal − diskon)` with half-up
   rounding to whole rupiah. Confirm the base (some shops tax the pre-discount
   subtotal) and whether prices are tax-inclusive.
7. **Kasbon on void.** Void is blocked once payments exist. Is the intended escape
   hatch a Kasbon write-off with a reason, or a dedicated "cancel sale and refund
   payments" flow?
8. **Negative stok default.** Defaulted to blocked
   (`izinkan_stok_minus=false`). Confirm this matches how the first shop counts.
9. **Staff identity.** One PIN means every sale and void is attributed to
   `pemilik`. Is a second PIN per staff member needed for v1 (it needs a staff
   table but still no roles)?
10. **Throttle storage.** In-memory per instance. If Vercel runs multiple
    instances, move to a `pin_attempts` table at `/architecture`.
11. **Business-date boundary.** A warung closing at 01:00 will see those sales
    land on the next `tanggal`. Is a configurable "day starts at 04:00" cutover
    needed, or is midnight acceptable for v1?
12. **Session lifetime on a shared counter device.** 12h absolute, no idle
    timeout. Should there be an idle lock (e.g. 15 min) so a passer-by cannot use
    an open register?

## Comments

2026-12-14 — Owner unavailable; product defaults settled by the lifecycle lead so implementation is not blocked. These override the corresponding open questions.

| Open question | Decision |
| --- | --- |
| Fractional qty | Integers only. A kg product is sold in whole units (e.g. `1 kg`, not `0.35 kg`). |
| Discount granularity | One transaction-level discount, stored as rupiah nominal plus a `discount_type` (`nominal`/`persen`) for display. Percent is converted once, server-side. |
| Kulakan harga_modal policy | Latest purchase cost overwrites `products.harga_modal`. Weighted average is a later refinement. |
| SKU vs barcode | One unique `sku` field serves both; the scanner types into the same search box. No separate barcode column. |
| Receipt width | 80mm print CSS; degrades to 58mm. `window.print()`, no PDF service. |
| PPN base | `tax = round((subtotal - discount) * tax_percent / 100)`, added on top of total. `tax_percent` defaults to 0. |
| Void with paid kasbon | Void is blocked when the linked Kasbon has payments; allowed when unpaid (the Kasbon is voided with the sale). |
| Negative stock default | Sales are blocked when stok is insufficient. No override in v1; Opname/koreksi is the repair path. |
| Staff identity | One PIN = one operator label from `app_settings.kasir_nama`. No per-user accounts. |
| Throttle storage | In-memory per-instance attempt counter (5 failures / 5 minutes). Not durable across instances; acceptable for one counter device. |
| Business-date cutoff | Asia/Jakarta. "Today" = `date_trunc('day', created_at at time zone 'Asia/Jakarta')`. |
| Idle lock | None in v1. Logout is explicit; the device is assumed to be at the counter. |

---

## Amendment 2026-12-14 — member, struk WhatsApp, Bluetooth printer (owner request)

Additional stories (numbered from 101):

101. As a kasir, I want an optional member picker on the register, so that a sale can be tied to a pelanggan without slowing down a walk-in customer.
102. As a kasir, I want to search members by nama or telepon and pick "Tanpa member" by default, so that identification never blocks checkout.
103. As a kasir, I want to add a member inline (nama + telepon) and have it selected immediately, so that a first-time member does not require leaving the register.
104. As a kasir, I want the selected member's nama and telepon shown in the cart and on the struk, so that I can confirm I picked the right person.
105. As a pemilik, I want a member directory with kunjungan, total belanja, and last visit, so that I can see who actually shops here.
106. As a pemilik, I want to edit or archive a member without deleting their transaction history, so that the numbers stay correct.
107. As a kasir, I want a "Kirim WA" action on the receipt when the sale has a member with a telepon, so that the customer gets the struk without paper.
108. As a kasir, I want the WA link to open wa.me with the complete struk text prefilled, so that sending takes one tap and no typing.
109. As a kasir, I want the WA action disabled with a clear hint when the member has no telepon or no member was chosen, so that I am not left guessing.
110. As a kasir, I want to print the struk to a Bluetooth thermal printer (58/80mm), so that the counter does not depend on a wired printer.
111. As a pemilik, I want to set the struk width in Pengaturan, so that a 58mm printer does not cut off the totals.
112. As a kasir, I want browser print as the always-available fallback, so that an unsupported browser or a missing printer never blocks a sale.
113. As a pemilik, I want the daily kas balance to mean cash in the drawer only, so that QRIS/transfer takings never create a phantom shortfall.
114. As a pemilik, I want a void to post its reversal on the day the money moves, so that a closed day never changes after the fact.

### Posting and integrity rulings

The authoritative table is `architecture.md` §9. In short: `kas_entries` is the **drawer** (tunai sale → `total`, non-cash sale → no row, kasbon DP → `dibayar`, void tunai → `total` out), revenue by method lives in `sales`, kasbon DP above `total` is rejected, duplicate `produk_id` lines are rejected server-side, discounts above subtotal are rejected (not clamped), the stok-minus toggle ships **default off** (this supersedes the "no override in v1" line in Comments), login throttle is 5/5 minutes, the sale prefix is `TP-`, the login route is `/masuk`, and the receipt route group is `(print)`.

### Out of scope for this amendment

Loyalty points, member tiers/pricing, WhatsApp Business API (wa.me only, no server-side messaging), Bluetooth pairing management inside the app, and ESC/POS images/logos.
