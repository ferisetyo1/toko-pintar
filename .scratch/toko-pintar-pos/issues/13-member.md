# 13 â€” Member directory

**Status:** done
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

## Implementation notes

Files (all under `src/app/(app)/member/`):

- `page.tsx` — server page: `readSearch` → `listMembers`, 50/page; `PageHeader` ("N member aktif|diarsipkan"), `MemberToolbar`, `Card` with table + `MemberPagination`. Inline error card with `RetryButton` when the query throws.
- `loading.tsx` + `_components/member-skeleton.tsx` — header, toolbar, 8 rows, pager (same geometry as the loaded page).
- `_components/filters.ts` — URL state (`q`, `arsip`, `page`), `PAGE_SIZE = 50`, `memberHref` (defaults omitted), `formatTelepon` (`0812 3456 7890`, em dash when empty).
- `_components/member-toolbar.tsx` — 240px `SearchInput`, 250ms debounce, `router.replace(..., { scroll: false })`; `Arsip` toggle chip (`?arsip=1`); `+ Tambah member`.
- `_components/member-form-modal.tsx` — one 440px `Modal` for add and edit; Nama required, Telepon optional, Catatan; submit disabled while pending; `fieldErrors` mapped per field, other server errors stay in the modal.
- `_components/member-row-menu.tsx` — `aria-haspopup="menu"`: Edit, Lihat transaksi, Arsipkan (`ConfirmDialog`, plain confirm) / Pulihkan (`arsip:false`), then `router.refresh()`.
- `_components/member-table.tsx` — 34px rows; Nama, Telepon, Kunjungan (right), Total belanja (right, `Money`), Terakhir (`14 Des`, em dash), Status pill `Aktif`/`Arsip`. Row is focusable; Enter/Space and click → `/transaksi?member=<id>` (keys inside the row menu are ignored). Empty copy `Belum ada member` + `Member ditambahkan dari kasir atau dari sini.`; filtered copy `Member tidak ditemukan`.
- `_components/member-pagination.tsx` — `Pagination` wrapper over `router.push`.
- `_components/retry-button.tsx` — `router.refresh()` retry for the error card.

Deviations / notes:

- `Terakhir` is formatted on the server via `formatDateTime` (Jakarta TZ) and passed to the client table as a display string, so no date lib lands in the client bundle.
- `/transaksi?member=<id>` is linked but does not exist yet (ticket 07); acceptance criterion 6 depends on it landing.
- Checks: `npx tsc --noEmit` clean, `npx eslint "src/app/(app)/member"` clean, plus an inline node assertion run over `formatTelepon` / `memberHref` / `readSearch`. `npm run build` / `next dev` not run (shared tree, per ticket instructions).
