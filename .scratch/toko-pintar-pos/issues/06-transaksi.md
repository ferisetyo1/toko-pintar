# 06 — Transaksi (list, detail, void, struk cetak)

**Status:** done
**Blocked by:** 01, 03
**Files owned:** `src/app/(app)/transaksi/page.tsx`, `src/app/(app)/transaksi/loading.tsx`, `src/app/(app)/transaksi/[id]/page.tsx`, `src/app/(app)/transaksi/[id]/loading.tsx`, `src/app/(app)/transaksi/_components/**`, `src/app/(print)/layout.tsx`, `src/app/(print)/print.css`, `src/app/(print)/struk/[id]/page.tsx`, `src/lib/sales-read.ts`, `src/lib/sales-void.ts`, `src/app/actions/sales-void.ts`

## Goal

Any sale can be found, explained down to its frozen HPP and its linked kas entry, reprinted, or corrected by a void that restores stock and cash and disappears from every report. Stories: 58, 59, 60, 61, 62, 63, 64, 65, 66, 91, 99. Also 37/38 for the printed struk content and 5 (design) for auto-print only with `?auto=1`.

## Scope (in)

- `/transaksi`: 40px toolbar (range chips Hari ini / 7 hari / Bulan ini / Kustom, metode select, `Cari no_struk` search) as one row; table NO STRUK (mono), WAKTU, PELANGGAN, ITEM, TOTAL (right, tabular), METODE, STATUS pill; void rows with struck-through muted amount and `danger` pill, sorted in place; row click and `Enter` open the detail; hover/focus `Cetak` icon action (always visible ≤1279px); server-side pagination 50 with `1–50 dari N`; result count `aria-live="polite"`; empty state `Tidak ada transaksi pada rentang ini`.
- `/transaksi/[id]`: header `‹ Transaksi`, `no_struk` as `h1`, status pill, `Cetak`, `Void transaksi`; subtitle `14 Des 2026 14:32 · Kasir Andi · Tunai`; line table (PRODUK, QTY, HARGA, HPP, SUBTOTAL) with the note `HPP dibekukan saat transaksi`; summary column (Subtotal, Diskon, PPN only when `ppn_persen > 0`, Total, Diterima, Kembalian, Laba kotor) plus the linked kas entry card linking to `/kas`; voided state is read-only with reason and time.
- Void dialog: 480px, names what reverses (`2 item kembali ke stok · kas keluar Rp 10.545`), reason textarea min 8 with a live counter, typed `no_struk` confirmation, danger confirm disabled until both pass; `KASBON_SUDAH_DIBAYAR` opens an info variant with a `Buka kasbon` link instead of a confirm button; `SUDAH_VOID` closes the dialog and refreshes.
- `/struk/[id]`: 80mm print layout per design §6.6 (shop name, address, phone, `no_struk` mono, date/time/kasir, dashed rules, line rows, subtotal/diskon/PPN/total/tunai/kembalian, `struk_footer`), screen version inside a 320px sheet with `Cetak`/`Kembali`, `VOID` watermark (`aria-hidden`) plus a textual `STRUK VOID` line, `window.print()` only with `?auto=1` after fonts settle.
- `(print)` route group: `layout.tsx` with no shell, imports `print.css` containing `@page { size: 80mm auto; margin: 4mm }`, the 72mm content width, the 58mm degradation, and `@media print` rules hiding screen chrome.
- `src/lib/sales-read.ts`: `listSales(f)`, `getSaleDetail(id)` (sale + lines via `json_agg` + kas entry + kasbon link), `getReceipt(id)` (sale + lines + settings footer — the single receipt read for `/struk/[id]`). `src/lib/sales-void.ts`: `voidSale` (architecture §4.2, 6 statements). `src/app/actions/sales-void.ts`: `voidSale` action with `requireSession()` and the documented `revalidatePath` set.
- `loading.tsx` for list (8 rows) and detail (header + items + summary).

## Scope (out)

- No checkout, no cart — ticket 03 owns `src/lib/sales-checkout.ts` and renders its receipt panel from `createSale`'s return value. This ticket owns the persistent receipt read (`getReceipt`) used by `/struk/[id]`; both read the same committed rows, so they cannot disagree on amounts.
- No editing of a sale, no partial refunds, no undo of a void.
- No report aggregates (ticket 09) and no kas book (ticket 07).

## Implementation notes

- Void order matters and is entirely in SQL (architecture §4.2): `tp_assert(status='selesai')` → `tp_assert(no kasbon_payments)` → restore stock + `masuk` movements (`ref_type='void'`, unique index prevents double restore) → one kas `keluar` for the original `dibayar` when > 0 → `kasbons.status='batal'` when unpaid → `sales.status='void'` + `void_alasan` + `void_at`. Implementation follows that order exactly; do not pre-check in JS and trust it.
- `getReceipt` is the only receipt read: it must render identically to what the register panel showed, so build it from `sales` + `sale_lines` + `app_settings.struk_footer` and nothing else. Do not copy SQL from 03's checkout; 03 does not import from this file.
- Range chips map to `tanggal` bounds server-side (4 presets, plus two date inputs for Kustom). Filters live in `searchParams`.
- `listSales` filters: `from`, `to`, `metode`, `q` (`no_struk` prefix), `status` (default: all, voided included). Order `created_at desc, id`.
- Detail money: `diskon` shown as `−Rp 500`; PPN row hidden entirely when `ppn_persen = 0` (not zeroed).
- Print: talent-free CSS only — no PDF service, no queue, no iframe. `?auto=1` = `useEffect` + `document.fonts.ready.then(() => window.print())`, once.
- Kasbon link: `sales.metode='kasbon'` → summary shows `Sisa kasbon` and a link to `/kasbon/<id>`; the kas entry card is absent when `dibayar = 0`.

## Acceptance criteria

1. `/transaksi` lists seeded sales newest first with `no_struk` in mono, time, pelanggan or `—`, item count from `jumlah_item`, total right-aligned tabular, metode, status.
2. Range chips, metode select, and `no_struk` search compose correctly, persist in the URL, and reset pagination to page 1.
3. Pagination reads `1–50 dari N`, disables at the ends, and the result count announces politely.
4. Void rows show a struck muted amount and a `Void` pill, stay findable by `no_struk`, and are excluded from the count of active sales if the filter says so.
5. `/transaksi/[id]` shows each line's snapshotted `harga_jual` and frozen `harga_modal`, the summary arithmetic (`total = subtotal − diskon + ppn`), `Laba kotor = total − Σ(harga_modal × qty)`, and the linked kas entry amount/tanggal/metode.
6. Void with a valid reason (≥8) and the exact typed `no_struk` succeeds in one transaction: one `masuk` movement per line, `stok` restored, one kas `keluar` equal to `dibayar` (none when 0), `status='void'`, `void_alasan`, `void_at`; the page then shows the voided state.
7. Voiding twice fails with `SUDAH_VOID`; voiding a sale whose kasbon already has payments fails with `KASBON_SUDAH_DIBAYAR` and the `Buka kasbon` link; an unpaid kasbon is set to `batal`.
8. A voided sale disappears from `/` omzet, `/laporan` figures, and `/kas` totals while its `stock_movements` and `kas_entries` rows remain (story 91/64).
9. `/struk/[id]` prints at 80mm with every required field (story 37) and the footer from `app_settings.struk_footer`; `?auto=1` opens the dialog once, no param requires a click.
10. A voided struk prints with the watermark and the `STRUK VOID` line; print preview hides sidebar, top bar, and the screen buttons.
11. `Cetak` from the list and from the detail navigates to the same struk; model keys or a missing `no_struk` are not exposed in copy.
12. List and detail skeletons match final geometry; 1024 and 1440 widths, no horizontal scroll.
13. `npm run build`, `npm run lint` pass.

## Tests

- `npm run build`, `npm run lint`.
- Manual: seeded branch → `/transaksi` → filter 7 hari + metode Tunai → open a sale → `Cetak` → print preview → back → `Void transaksi` with reason + typed number → confirm banner → `/kas` shows the `void` keluar → `/laporan` excludes it.
- SQL after a void: count `stock_movements` with `ref_type='void' and ref_id=<id>` equals line count; `select stok from products where id=<produk>` equals ledger sum; second void attempt returns `SUDAH_VOID`.
- Ticket 11 formalizes as `tests/db/void.test.ts` and the HTTP smoke test's receipt assertion.

## Notes for the implementer

- Next.js 16: `params` and `searchParams` are Promises — `const { id } = await params`.
- `/struk/[id]` sits in `(print)`, so it does **not** inherit the `(app)` guard; call `requireSession()` in the print layout or the page itself (architecture §5 keeps the receipt behind the session — no public link).
- `window.print()` must be inside a `'use client'` leaf component; the page itself stays a Server Component.
- Print CSS belongs in `(print)/print.css` imported by `(print)/layout.tsx`; do not edit `globals.css` (01 owns it, 12 polishes it).
- Never mutate `sale_lines` or the original movements — void is state plus new rows only.
- Confirmation cost is the guard, not a permission (design §3.4): typed `no_struk`, no role checks anywhere.
- Tables: `caption` visually hidden, `th scope="col"`, money right-aligned via the inherited tabular numerals.

---
## Amendment 2026-12-14 (authoritative — see architecture.md §9)

- Void of a **tunai** sale posts `kas keluar = total` on **today's** business date; a non-cash sale posts no kas row. Reject with `SUDAH_DITUTUP` when today is already closed.
- Unpaid linked kasbon becomes `batal` in the same batch, including a `dihapuskan` one. A kasbon with payments still blocks the void.
- Receipt route group `(print)`: `(print)/layout.tsx` calls `await requireSession()` unconditionally and imports `(print)/print.css`; do not touch `globals.css`.
- Receipt shows member nama/telepon when `sales.pelanggan_id` is set; `getReceipt` selects it.
- The three delivery actions (Cetak / Bluetooth / Kirim WA) reuse `components/receipt/ReceiptActions` from ticket 03 on the detail page.
- Sale numbers are `TP-`; void confirmation types the `no_struk`.
- `listSales` accepts a `member?: string` filter (`sales.pelanggan_id = $member`) so `/transaksi?member=<id>` works; the toolbar shows an active filter chip with the member name and a clear button.
- The detail page reuses `components/receipt/ReceiptActions` from ticket 03; do not fork a second receipt renderer.

## Implementation notes

Delivered 2026-12-14.

- Files: `src/lib/sales-read.ts`, `src/lib/sales-void.ts`, `src/app/actions/sales-void.ts`, `src/app/(app)/transaksi/{page,loading,error}.tsx`, `src/app/(app)/transaksi/_components/search.ts`, `src/app/(app)/transaksi/[id]/{page,loading}.tsx`, `src/app/(app)/transaksi/[id]/_components/void-dialog.tsx`, `src/app/(print)/{layout.tsx,print.css}`, `src/app/(print)/struk/[id]/page.tsx`, `src/app/(print)/struk/[id]/_components/{auto-print,cetak-button}.tsx`.
- `voidSale` batch: (`select tp_assert(status='selesai','SUDAH_VOID')`) → (`select tp_assert(no kasbon_payments,'KASBON_SUDAH_DIBAYAR')`) → (`select tp_assert(no kas_closures today,'SUDAH_DITUTUP')`) → stock restore + `masuk` movements (`ref_type='void'`) → one `kas_entries` `keluar` `kategori='void'`, `nominal=total`, `tanggal=businessDate()` only when `metode='tunai'` → `kasbons.status='batal'` for `aktif`/`dihapuskan` → `sales.status='void'`, `void_alasan`, `void_at`. Reason ≥ 8 and typed `no_struk` re-verified before the batch.
- `getReceipt(id)` returns `{ sale: ReceiptSale; settings: ReceiptSettings }` from `sales` + `sale_lines` + `app_settings` only (member nama/telepon via `sales.pelanggan_id`). `getSaleStatus(id)` is the one-column void flag the struk needs, because `ReceiptSale` intentionally carries no status.
- Imported from ticket 03: `@/components/receipt/receipt-actions` (`ReceiptActions`), `@/lib/receipt` types/labels/`waHref`; no forked receipt renderer.
- Default range is `Bulan ini` (a bare `/transaksi` shows seeded history); `Kustom` falls back to the 7-day window with an alert when dates are invalid. Rows are server-rendered; the whole row opens the detail through the `no_struk` link overlay, `Cetak` is a separate `/struk/[id]` link.
- DB check (throwaway script, deleted): voided seeded `TP-20261115-0002` (3 lines, total 285.000) → 3 `masuk` movements, each product's `stok` back to `sebelum + qty`, one `kas_entries` `keluar/void/285.000` on 2026-12-14, `status='void'`, `v_stok_rekonsiliasi` 0 rows, second void → `SUDAH_VOID`. A kasbon sale with payments → `KASBON_SUDAH_DIBAYAR`, sale and stock untouched. No seeded unpaid-kasbon sale remained, so the `batal` branch was not exercised on seed data.
- `npx tsc --noEmit` clean repo-wide; `npm run lint` clean.
