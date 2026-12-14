# 13 â€” Member directory

**Status:** ready-for-agent
**Blocked by:** 01, 06
**Files owned:** `src/app/(app)/member/**` only. The sidebar nav item is added by the lead after 01 lands (do not edit the shell). No `src/lib/**`, no `src/app/actions/**` â€” reuse ticket 01's exports.

## Goal

Stories 104, 105, 106 (member directory), plus the row-action filter into Transaksi. A member is a `pelanggan` row; the register (ticket 03) already selects one per sale, and kasbon requires one.

## Scope (in)

- `/member` route: dense table (34px rows) with columns Nama, Telepon, Kunjungan, Total belanja, Terakhir, Status, row actions.
- Server-side search `?q=` over nama/telepon, 50 rows/page with `Pagination`, using `listMembers` from `src/lib/pelanggan.ts`.
- `+ Tambah member` and row `Edit` open a 440px modal (Nama required, Telepon optional, Catatan) wired to `addCustomer` / `updateCustomer` actions from ticket 01.
- `Arsipkan` uses `ConfirmDialog` (plain confirm, no typing) â†’ `setCustomerArchived(id, true)`. `Pulihkan` for archived rows.
- Row click â†’ `/transaksi?member=<id>`; `Lihat transaksi` duplicates that link. Empty state, loading skeleton (8 rows), error retry.

## Scope (out)

- No member deletion, no points/tiers, no member pricing.
- No register changes (ticket 03), no kasbon logic (ticket 08).
- No sidebar edit.

## Implementation notes

- Use the `(app)` shell; do not add a layout.
- Import `listMembers`, `getMember`, `addCustomer`, `updateCustomer`, `setCustomerArchived` â€” do not write SQL.
- `total_belanja` is a string (bigint cast) â€” parse once at the display boundary via `Money`.
- Filter archived with `?arsip=1` toggle (chip in the toolbar), default aktif only.
- Modal form follows `Field` + `Button` patterns; disable submit while pending; server error stays in the modal.
- Search input debounced 250ms, updates the URL with `router.replace`, keeps scroll.

## Acceptance criteria

1. `/member` lists active members with kunjungan, total belanja, and last purchase date; totals match `sales` for that pelanggan (voids excluded).
2. Searching `siti` or `0812` narrows the list server-side; the query survives a reload.
3. Adding a member from `/member` makes it selectable in the kasir member picker without a reload.
4. Editing nama/telepon updates the row and the next receipt.
5. Archiving removes the row from the default list, keeps its transactions, and can be undone with `Pulihkan`.
6. Row click lands on `/transaksi?member=<id>` filtered to that member.
7. Empty, loading, and error states render per design Â§13.4.
8. `npx tsc --noEmit`, `npm run lint`, `npm run build` pass.

## Tests

`npm run build`; manual: add â†’ edit â†’ archive â†’ restore â†’ filter transactions. No new test files (ticket 11 owns `tests/`).
