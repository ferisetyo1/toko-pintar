# 03 â€” Kasir (register)

**Status:** done
**Blocked by:** 01
**Files owned:** `src/app/(kasir)/layout.tsx`, `src/app/(kasir)/kasir/page.tsx`, `src/app/(kasir)/kasir/loading.tsx`, `src/app/(kasir)/kasir/_components/**`, `src/lib/sales-checkout.ts`, `src/app/actions/sales-checkout.ts`

## Goal

A cashier can take a full sale at counter speed: search or scan, add to cart, discount, pay tunai/QRIS/transfer/debit/kasbon, and hand over a printed struk â€” nothing reflows, nothing double-posts, nothing goes negative. Stories: 17â€“40, 97, 100. Also 21 (merge lines), 32 (idempotency), 33â€“34 (stock guard and the setting), 35/75 (kasbon sale), 36â€“39 (receipt), 40/98 (fixed skeleton).

## Scope (in)

- Route group `(kasir)` with its own `layout.tsx` (no shell): full-bleed `h-dvh grid-rows-[44px_minmax(0,1fr)] grid-cols-[minmax(0,1fr)_340px]`, 44px header (shop name, `Kasir: <nama>`, date, kas balance, logout icon-button), `<main>` with a visually hidden `h1`.
- Left region: category chips (`Tabs` chip variant, `Semua` first), search input (`role="search"`, autofocus, `/` focuses, `Esc` clears), product grid `repeat(auto-fill, minmax(150px,1fr))` with 56px tiles, `min-h-0 overflow-y-auto` in its own box. Client-side filter over the preloaded grid payload (â‰¤800 rows) by `nama`/`sku`; exact-SKU match wins on `Enter`; `ArrowUp/ArrowDown` rove tile focus; no-match message with `+ Tambah produk` â†’ `/produk?new=1`.
- Right region (340px): cart header (`N item`, `Kosongkan` with a â‰¥5-line confirm), scrolling body with 56px lines (nama, subtotal, `Rp x Ã— qty`, `QtyStepper` 24px, `âˆ’` at qty 1 becomes `trash` and removes immediately), footer (Subtotal, Diskon `F4`, PPN row only when enabled, `TOTAL` 28px), sticky pay bar button with keycap `F2` and inline "Keranjang kosong" reason when disabled.
- Payment sheet (`Modal` 440px): method segmented control (tunai/qris/transfer/debit/kasbon), quick-tender chips `Uang pas / 20.000 / 50.000 / 100.000` that write the numeric field, digits-only tender with `Rp` prefix, live kembalian (`success-ink`, `Rp 0` quieter), inline `Diterima kurang Rp X dari total.` blocking submit, non-cash shows only `Diterima = total`, kasbon swaps to Pelanggan combobox (search + `+ Pelanggan baru` via 01's `addCustomer`) plus optional DP, `Menyimpanâ€¦` in-button state, `Esc` suppressed while in flight.
- Idempotency: `crypto.randomUUID()` created **once when the sheet opens**, reused on every retry of that submission (story 32).
- Receipt panel replacing the cart body after success: `INV`/`TP` number in mono, date/time/method, lines, Total/Diterima/Kembalian, `Cetak struk` â†’ `/struk/<id>?auto=1`, `Transaksi baru` (`F8`/`Enter`) â†’ clear cart, reset key, focus search.
- Discount modal (`F4`): `Nominal | Persen` segmented, rejection `Diskon melebihi subtotal Rp X` with the confirm disabled, percent converted to rupiah once on the server.
- Shortcut cheatsheet (`?`), 320px, read-only, listing design Â§8.1 â€” every shortcut also has a visible control.
- Below 1024px: centered `Perbesar jendela ke minimal 1024px` notice instead of a broken grid.
- `src/lib/sales-checkout.ts`: `computeSaleTotals` (pure), `computeKembalian` (pure), `createSale` (architecture Â§4.1, 7 statements, one batch). The receipt panel's view model comes from `createSale`'s `RETURNING *` (sale + lines), so no extra read is needed.
- `src/app/actions/sales-checkout.ts`: `createSale` action â€” `requireSession()`, validate exactly the architecture Â§3 arg shape, call the module, `revalidatePath` for `/kasir`, `/`, `/transaksi`, `/kas`, `/produk`, `/stok`, translate `23505` on the idempotency key into `ok: true` with the committed sale.
- `loading.tsx`: tile skeletons Ã—12 only; input is never blocked.

## Scope (out)

- No void, no sales list, no sale detail â€” ticket 06 owns `src/lib/sales-read.ts`, `src/lib/sales-void.ts`, `actions/sales-void.ts`, and `/struk/[id]`.
- No changes to `(app)` shell, `globals.css`, or `src/components/ui/**` (01). If a primitive needs a fix, note it for 12 and work around it.
- No persisted cart, no offline mode, no barcode hardware integration beyond keyboard behaviour.

## Implementation notes

- Cart is client state only (`useReducer` in `_components/cart.tsx`); nothing is sent to the server until checkout. Merge lines by `produkId` before building the payload (architecture Â§4.1 note under S3).
- `createSale` payload: `{ lines: [{produkId, qty}], diskonTipe, diskonInput, metode, dibayar, pelangganId?, catatan?, idempotencyKey }`. Prices, totals, tax, and `no_struk` are computed in SQL (S1) and are **not** taken from the client.
- On `ok: false` keep the cart byte-identical, show the field/line error and a toast (story 100). `STOK_KURANG` â†’ re-read the grid so the short tile shows the new stok; `TOTAL_BERUBAH` â†’ `Harga berubah, muat ulang keranjang.`
- Kasbon method: `pelangganId` required (story 77 â†’ server constraint `sales_kasbon_pelanggan_check`), DP defaults 0, `dibayar â‰¤ total`.
- Non-cash: `dibayar = total` exactly. Tunai: `dibayar â‰¥ total`, else the DB check rejects.
- `izinkanStokMinus` is read server-side; the tile disabled state is a courtesy. Zero-stock tile: `aria-disabled`, `opacity-60`, toast `Stok <nama> habis.` â€” the server still rejects if the setting is off.
- Receipt rendering uses the sale and lines returned by `createSale` plus the current settings footer; `/struk/[id]` (ticket 06) reads the same rows through `getReceipt`, so the two cannot disagree on amounts even though the code paths differ.
- Must keep the grid and cart regions non-reflowing: both scroll internally with `min-h-0`; the pay bar is `sticky bottom-0` inside the cart column, not `fixed`.
- `aria-live="polite"` on the cart total only (debounced 300ms), `role="alert"` on checkout errors; 44px touch targets on `pointer: coarse`.

## Acceptance criteria

1. Search autofocuses on load and after every completed sale; typing filters live; `Enter` on an exact SKU adds that product and clears the field; no match shows `Tidak ada produk cocok untuk "â€¦"` with the add-product link.
2. Clicking a tile adds one unit; clicking again increments the same line (no duplicate line); `+/âˆ’` and remove work; removing the last unit removes the line.
3. Item count, per-line subtotal, and running total update instantly; the cart total announces via `aria-live` â€” no server round trip.
4. `F2` opens the sheet with a cart, `F4` opens discount, `/` focuses search, `Esc` clears search or closes a sheet, `?` opens the cheatsheet, `F8` starts a new sale after a receipt.
5. Discount above subtotal is refused client-side and by the server; percent input converts once and stores rupiah.
6. Tunai below total keeps submit disabled with `Diterima kurang Rp X dari total.`; a valid tender posts and shows kembalian; non-cash asks for no tender and no kembalian.
7. A completed sale: one `sales` row, one `sale_lines` per line with frozen `harga_modal`, one `keluar` movement per line, exactly one kas `masuk` when `dibayar > 0`, `no_struk` in `TP-YYYYMMDD-NNNN`; verified in SQL.
8. Double-clicking submit, or replaying the same request, produces exactly one sale (idempotency key reused) and one struk.
9. Selling a zero-stok product is blocked with a clear Indonesian message while `izinkan_stok_minus = false`, and allowed when the setting is on.
10. Kasbon sale requires a Pelanggan, accepts a DP, writes a `kasbons` row with `sisa = total âˆ’ dibayar`, and writes no kas entry when the DP is 0.
11. After success the cart is cleared, the receipt panel shows the same numbers as `/struk/<id>`, `Cetak struk` opens the print route with `?auto=1`, and focus returns to search.
12. Cart growth never moves the grid, the pay bar, or the total; at 1024Ã—768 and 1280Ã—800 there is no horizontal scroll; below 1024 the notice renders.
13. A failed checkout leaves the cart exactly as before and offers a retry with the same key.
14. `npm run build`, `npm run lint` pass.

## Tests

- `npm run build`, `npm run lint`.
- Manual, seeded branch: login â†’ `/kasir` â†’ search `indomie` â†’ Enter â†’ add 2 more items â†’ `F4` discount 500 â†’ `F2` â†’ Uang pas â†’ save â†’ assert struk â†’ double-click save on a second sale to confirm one row â†’ `F8` â†’ new sale.
- SQL after a sale: `select count(*) from stock_movements where ref_id = <sale>` = line count; `select count(*) from kas_entries where ref_id = <sale>` = 0 when `dibayar = 0` and 1 otherwise; `select sum(qty_delta) from stock_movements where produk_id = ...` = `products.stok`.
- Ticket 11 formalizes these as `tests/db/checkout.test.ts`; do not write test files here.
- Manual shortcut pass with the keyboard only, no mouse, from empty cart to printed receipt.

## Notes for the implementer

- Next.js 16: the register page is a Server Component that reads settings, active products, and categories in one `readBatch`, then hands a plain serializable payload to the client component. Do not `await` anything inside the client component.
- Server actions from a client component: import the action from `src/app/actions/sales-checkout.ts`. Never import `lib/sales-checkout.ts` in a `'use client'` file.
- The `useActionState`/`useTransition` route: keep the previous state on failure; do not `router.refresh()` before the response.
- Tailwind v4: use `h-dvh`, not `h-screen`; `min-h-0` on both scroll boxes or the cart will push the layout.
- Money inputs are text with digits-only handling and `parseRupiah` from 01 â€” no `type="number"`.
- `crypto.randomUUID()` needs a secure context; on `http://localhost` it works. Generate the key in the sheet's open handler, not on every render.
- 34px is the table row height; the register uses 44/56px targets because thumbs. Do not shrink them to fit more lines.

---
## Amendment 2026-12-14 (authoritative — see architecture.md §9)

- Kas scope: `kas_entries` is cash-drawer only. Post `total` (not `dibayar`) for tunai, **no row** for qris/transfer/debit, `dibayar` for kasbon DP.
- Member: `sales.pelanggan_id` is the member link (nullable, required for kasbon); `pelanggan.arsip` added; `searchMembers`, `listMembers`, `getMember`, `updateCustomer`, `setCustomerArchived` live in `src/lib/pelanggan.ts` (ticket 01).
- Register: optional member picker in the cart, inline add, three receipt delivery actions (Cetak / Bluetooth ESC/POS / Kirim WA). New owned files: `src/lib/receipt.ts`, `src/components/receipt/**`.
- `(kasir)/layout.tsx` first line `await requireSession()`.
- Duplicate `produk_ids` are rejected server-side (`VALIDASI`), never merged.
- No `LEAST` clamp on kasbon DP: `dibayar > total` ? `BAYAR_KURANG`.
- `computeSaleTotals` rejects diskon > subtotal (no clamp). Add `getSaleByKey(idempotencyKey)`.
- Sale prefix `TP-YYYYMMDD-NNNN`; low-stock tile badge is in AC.

---
## Implementation notes (2026-12-14)

**Files added**

- `src/app/(kasir)/layout.tsx` — `await requireSession()` first, 44px header (shop name · `Kasir:` · date · kas balance · `Keluar`), grid `minmax(0,1fr) 340px` via `--cart-w`, `ToastProvider`, `<1024px` notice.
- `src/app/(kasir)/kasir/page.tsx` — one `readBatch` (settings without `pin_hash`, active products ≤800, categories) → plain payload.
- `src/app/(kasir)/kasir/loading.tsx` — 12 tile skeletons only.
- `src/app/(kasir)/kasir/_components/` — `cart.ts` (reducer + `hitungTotals`, no JSX), `register.tsx`, `cart-panel.tsx`, `payment-sheet.tsx`, `modals.tsx` (diskon + cheatsheet), `member-picker.tsx`, `receipt-panel.tsx`, `logout-button.tsx`.
- `src/lib/sales-checkout.ts`, `src/lib/receipt.ts`, `src/app/actions/sales-checkout.ts`, `src/components/receipt/receipt-actions.tsx`.

**Batch (one `runBatch`, 7 statements)**

1. S1 CTE `v→p→t→d→tax→tot→c` + `insert into sales` (prices/tax/total/`no_struk`/`kasir` all in SQL).
2. S2 `insert into sale_lines … returning *` (frozen `harga_modal`).
3. S3 guarded `update products … returning p.id, p.stok, v.qty, v.ord` + movements joined on `ord`.
4. S4 `tp_assert(movements = n, 'STOK_KURANG')`.
5. S5 `tp_assert(lines = n and totals match, 'TOTAL_BERUBAH')`.
6. S6 kas `masuk`: tunai → `total`, kasbon → `dibayar`, others → no row (amendment §9.1).
7. S7 `kasbons` only for kasbon with `total > dibayar`.

No `LEAST` clamp: `dibayar > total` on kasbon hits `sales_dibayar_check` → `BAYAR_KURANG`. Duplicate `produkId` rejected before SQL. `23505` on `sales_idempotency_key_key` re-reads via `getSaleByKey` and returns the committed sale.

**Member / WA / Bluetooth**

- Member: optional picker in the cart, `cariMember` (server action → `searchMembers`) typeahead, `+ Tambah member baru` → `addCustomer`; required for kasbon, sent as `pelangganId`.
- WA: `receiptText` (plain text, 32/48 cols) → `waHref` (`normalizePhone` → `628…`); link when the member has a number, disabled button + hint otherwise.
- Bluetooth: Web Bluetooth, service `0x18f0` / characteristic `0x2af1`, `buildEscPos` split into ≤100-byte `writeValue` chunks; Indonesian errors for cancel/unsupported/disconnect, GATT closed on sheet unmount.

**Deviations**

- Shortcut cheatsheet uses `Modal size={400}`: `components/ui/modal` offers no 320px width and is not owned by this ticket (note for 12).
- Kas `kategori` is `'penjualan'` for both methods (schema allows any 1–40 chars; `ref_type` carries the semantics).
- Receipt panel focuses the search field after success (AC 11); `F8` also starts the new sale.

**Verification**

- `npx tsc --noEmit` clean, `npm run lint` clean.
- Throwaway root `.mjs` ran the 7 statements on the real schema for `tunai`, `qris`, and `kasbon` (DP 0), asserted post-conditions (1 line, 1 movement, `TP-<date>-%`, total, kas row only for tunai, kasbon row only for kasbon), then aborted the batch with `tp_assert(false,'ROLLBACK_TEST')`; snapshot before/after identical. Script deleted.

**Ticket 06 imports**

- `getSaleByKey`, `toReceiptSale`, `SaleResult`/`SaleRow`/`SaleLineRow` from `src/lib/sales-checkout.ts`.
- `ReceiptSale`, `ReceiptSettings`, `receiptLines`/`receiptText`, `buildEscPos`, `waHref`, `METODE`/`METODE_LABEL` from `src/lib/receipt.ts`.
- `ReceiptActions` from `src/components/receipt/receipt-actions.tsx` (default `panel`, `variant="compact"` for row actions).
