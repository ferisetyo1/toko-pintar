# 04 — Produk (list, create, edit, ledger, kategori)

**Status:** done
**Blocked by:** 01
**Files owned:** `src/app/(app)/produk/page.tsx`, `src/app/(app)/produk/loading.tsx`, `src/app/(app)/produk/[id]/page.tsx`, `src/app/(app)/produk/[id]/loading.tsx`, `src/app/(app)/produk/_components/**`

## Goal

The owner can find, add, fix, and archive any of ~800 produk in seconds, and read the stock ledger that explains every count. Stories: 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 57, 99. Data layer for all of it already exists in ticket 01 (`lib/products.ts`, `lib/stock.ts`, `actions/products.ts`) — this ticket is the screens.

## Scope (in)

- `/produk`: dense table (SKU mono 12px, NAMA, KATEGORI, JUAL, MODAL, STOK with `satuan` and `⚠`/`danger-ink` at 0, `⋯` row menu), inline toolbar (search 240–320px, kategori select, `⚠ Stok rendah` filter chip, right-aligned `+ Produk baru` and `Kategori`), server-side pagination at 50 with `1–50 dari N` and `‹ 1/9 ›`, sticky header, 34px rows, money right-aligned tabular.
- Filters and pagination are `searchParams` (server re-render). Ordering deterministic (`nama, id`).
- `+ Produk baru` / `?new=1`: `Modal` 560px — SKU, nama, kategori select (+ inline `+ Kategori`), satuan (datalist `pcs/bks/dus/kg`), harga jual, harga modal, stok minimum, optional `Stok awal` with the note "Dibukukan sebagai pergerakan masuk"; per-field inline errors; duplicate SKU is `role="alert"` and keeps the modal open.
- Row menu: `Ubah` (→ `/produk/[id]`), `Riwayat stok` (same), `Arsipkan` (plain confirm, copy "Produk arsip hilang dari kasir, riwayat tetap utuh.").
- `Kategori` `Modal` 400px: ordered list, drag handles, inline rename, `+ Tambah`, delete disabled with an explanation when non-empty (story 57).
- `/produk/[id]`: 440px detail column (SKU, nama, kategori, satuan, harga jual, harga modal, stok minimum) with a sticky footer `Simpan` disabled until dirty; 11px note "stok tidak bisa diubah di sini — pakai Opname" tied via `aria-describedby`; read-only stok + `modal` in the subtitle bar; `Arsipkan` in the header.
- Right column: `Pergerakan stok` table (TANGGAL, JENIS pill, QTY signed, STOK = `stok_setelah` right-aligned, SUMBER with `Penjualan TP-…`/`Kulakan`/`Opname`/`Awal`), empty state `Belum ada pergerakan`, footer `Lihat semua` when truncated, `Opname` button → `/stok/opname?produk=<id>`.
- `loading.tsx` for both routes with matching geometry (8 rows; form + 6 ledger rows).
- Empty state `/produk` when the catalog is empty: `Belum ada produk` + CTA.

## Scope (out)

- No new lib/action files; no SQL in pages beyond what `lib/products.ts`/`lib/stock.ts` expose. If a query is missing, request it from 01's owner rather than duplicating it here.
- No price history and no stok editing on the form (story 46 is satisfied by frozen `sale_lines`; editing a price must not touch history).
- No CSV import/export, no barcode label printing.

## Implementation notes

- Reads: `listProducts(f)` (filter `{ q, kategoriId, lowStock, arsip, limit, offset }`) returns `{ rows, total }` with `count(*) over()`; `getProduct(id)` returns product + `listMovements({ produkId, limit: 20, offset })`; call both inside one `readBatch` where possible.
- Writes go through 01's actions: `saveProduct`, `archiveProduct`, `saveCategory`, `deleteCategory`, `reorderCategories`. Never call `lib/*` from a client component.
- Save product action returns `SKU_DUPLIKAT` with `fields.sku`; map it to the inline error and focus that field.
- `Stok awal` only on create (story 43); on edit the field is absent, not disabled — an absent control cannot be "fixed" by an implementer later.
- Money fields: text inputs with `parseRupiah`, `Rp` prefix, digits on focus and thousands dots on blur; never `type="number"`.
- Ledger `JENIS`: `masuk` success, `keluar` neutral, `koreksi` warning; the pill text is the label, colour is redundant.
- Row menu uses `aria-haspopup="menu"`; at ≤1279px actions are always visible (no hover-only affordance on touch).
- Sortable headers: `<button>` inside `th` with `aria-sort` — only if you implement sorting; otherwise omit the affordance entirely rather than faking it.

## Acceptance criteria

1. `/produk` lists seeded produk with SKU in mono, money right-aligned with tabular numerals, `stok` showing `24 pcs`, and `⚠` for `stok <= stok_minimum`, `0` in `danger-ink`.
2. Search matches nama and SKU case-insensitively; the kategori filter, the low-stock chip, and pagination all work together and survive a page reload (state in the URL).
3. Pagination reads `1–50 dari N`, disables `‹` on the first page and `›` on the last, and keeps the toolbar in place.
4. Creating a produk with `Stok awal = 30` writes the product plus exactly one `masuk` movement with `ref_type='awal'` and `stok_setelah = 30`; with the field empty, no movement is written and `stok = 0`.
5. A duplicate SKU (including a case/whitespace variant) is rejected with an inline message, the modal stays open, and the field receives focus.
6. Editing nama/kategori/satuan/prices saves and a later sale still shows the old `harga_jual` and `harga_modal` on past `sale_lines` (nothing historical changes).
7. Archiving hides the produk from `/produk` default view and from the register, while `/produk/[id]` and historical sale lines still resolve it.
8. `/produk/[id]` shows the ledger with `stok_setelah` per row, source labels, and a correct `Belum ada pergerakan` empty state; `Lihat semua` appears only when truncated.
9. `Simpan` is disabled until the form is dirty; `Opname` navigates to `/stok/opname?produk=<id>`.
10. Category manager renames, adds, reorders (drag), and refuses to delete a non-empty category with a visible explanation.
11. Both routes render their skeletons without layout shift; 1024 and 1440 widths show no horizontal scroll.
12. `npm run build`, `npm run lint` pass.

## Tests

- `npm run build`, `npm run lint`.
- Manual: create with stok awal → check `/stok` and `/kasir` see it → edit price → sell it → confirm `/produk/[id]` ledger shows the `keluar` row with the new `stok_setelah` → archive → confirm it is gone from `/kasir` and still visible in `/transaksi` history.
- SQL: `select jenis, qty_delta, stok_setelah, ref_type from stock_movements where produk_id = <id> order by created_at`.
- Duplicate SKU: create `indomie` twice; second attempt must fail on `products_sku_key` and surface as `SKU_DUPLIKAT`.

## Notes for the implementer

- Next.js 16: `searchParams` and `params` are Promises — `const { q } = await searchParams`.
- Filters are links/`<form>` navigations, not client fetches: no route handlers exist in this app (architecture §1).
- Validation messages are Indonesian; identifiers stay English. `fieldErrors` come back as `error.fields`.
- Table markup: `caption` visually hidden, `th scope="col"`, `tabular-nums` inherited from `body` — never re-declare it per cell.
- The create modal is a route-less modal; `?new=1` must open it on load and clean the param on close (`router.replace('/produk')`).
- Tailwind v4: 34px row height comes from `--row-h`; use the token utility, not `h-[34px]`.
- Do not add optimistic rows: stok and product lists are server-confirmed (design §8.4).

---
## Amendment 2026-12-14 (authoritative — see architecture.md §9)

- The member nav item (`/member`, icon `users`, after Kasbon) is added by the lead in the shell; this ticket does not edit the shell.

---

## Implementation notes

Built `src/app/(app)/produk/**` only; no lib/action/UI-kit/shell edits.

**Files**

- `page.tsx` — `/produk`: header (`{N} aktif` / `{N} diarsipkan`), toolbar, 34px table (SKU mono, Nama, Kategori, Jual, Modal, Stok `n satuan` + `⚠`), 50/page `Pagination`, empty + filtered-empty states. `searchParams` is awaited inside a `<Suspense>` child (cacheComponents/PPR), fallback = `ProdukSkeleton`.
- `loading.tsx` — `ProdukSkeleton` (header, toolbar, 8 rows, pagination).
- `[id]/page.tsx` — header with `Aktif`/`Diarsipkan` badge + `Arsipkan`/`Pulihkan`, `SKU · kategori · satuan · stok n · modal Rp x` bar, 440px detail column + ledger (`TANGGAL, JENIS pill, QTY signed, STOK, SUMBER, KETERANGAN`), `Belum ada pergerakan`, `Opname → /stok/opname?produk=<id>`, `Lihat semua` only when truncated.
- `[id]/loading.tsx` — `ProdukDetailSkeleton` (7 field rows + 6 ledger rows).
- `_components/`: `filters.ts` (searchParams ⇄ href, pure), `produk-toolbar.tsx` (debounced `?q=`, kategori select, `Stok rendah` + `Arsip` chips, `Kategori`, `Tambah produk`), `create-product-modal.tsx` (`Modal` 560), `product-fields.tsx` (shared fields, inline `+ Kategori`, focus-first-invalid), `money-input.tsx` (digits on focus, dots on blur, `Rp` prefix), `product-edit-form.tsx` (dirty-gated `Simpan`, sticky footer, `role="status"`), `category-modal.tsx` (`Modal` 400, drag reorder, inline rename, disabled delete + visible reason), `row-menu.tsx` (`aria-haspopup="menu"`, Ubah / Riwayat stok / Arsipkan — or Pulihkan on an archived row), `archive-product-button.tsx` (`Arsipkan` with plain confirm, or `Pulihkan` with no confirm), `produk-pagination.tsx`, `produk-skeleton.tsx`, `produk-detail-skeleton.tsx`.

**Imports used**

- `lib/products`: `listProducts`, `getProduct`, `listCategories` (type `ProductRow`, `CategoryRow`).
- `lib/stock`: `listMovements` (type `MovementRow`).
- `app/actions/products`: `saveProduct`, `archiveProduct`, `unarchiveProduct`, `saveCategory`, `deleteCategory`, `reorderCategories`.
- `lib/money` (`formatRupiah`, via `Money`), `lib/date` (`businessDate`, `formatTanggal`).

**Restore (`Pulihkan`)**

Wired after the lead added `setProductArchived` + `unarchiveProduct`: the row menu swaps `Arsipkan` for `Pulihkan` on an archived row (the `arsip=1` view), and `/produk/[id]` renders `Pulihkan` beside the `Diarsipkan` badge instead of hiding the archive button. Restore has no confirm dialog (non-destructive and re-archivable in one click); success goes through `router.refresh()`, so there are no optimistic rows.

**Deviations / gaps for the lead**

1. `SKU_DUPLIKAT` does **not** arrive in `fieldErrors` (`AppError` carries no `fields` for constraints), so the client maps `code === "SKU_DUPLIKAT"` onto the `sku` field; modal stays open and the field gets focus.
2. `Lihat semua` expands in place with `?mv=all` (limit 200): no full-ledger route exists (`/stok` does not filter by product). Swap the href for ticket 05's route if one lands.
3. `SUMBER` prints the ref-type label (`Penjualan`, `Kulakan`, `Opname`, `Awal`, `Void`) — `MovementRow` carries no `no_struk`, so `Penjualan TP-…` is not reachable from `lib/stock.ts`.
4. `listProducts` + `listCategories` are two awaits, not one `readBatch`: the lib signatures take no executor and this ticket may not change them.
5. The empty-catalog CTA is a link to `/produk?new=1` (opens the modal on load) because the create modal lives in the client toolbar.

**Checks**

- `npx tsc --noEmit`: no errors under `src/app/(app)/produk/**`.
- `npx eslint "src/app/(app)/produk"`: clean.
- `readSearch`/`produkHref` round-trip verified ad hoc with `node --experimental-strip-types`: `{q,kategori,lowStock,arsip,page}` → `/produk?q=indomie&kategori=k1&lowStock=1&page=2`; invalid `page` → `1`; empty → `/produk`.
- `npm run build`/`dev` not run (shared tree, per instructions).
