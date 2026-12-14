# 08 — Kasbon (daftar, pelanggan, detail, bayar, hapuskan)

**Status:** ready-for-agent
**Blocked by:** 01
**Files owned:** `src/app/(app)/kasbon/page.tsx`, `src/app/(app)/kasbon/loading.tsx`, `src/app/(app)/kasbon/[id]/page.tsx`, `src/app/(app)/kasbon/[id]/loading.tsx`, `src/app/(app)/kasbon/_components/**`, `src/lib/kasbon.ts`, `src/app/actions/kasbon.ts`

## Goal

No debt is remembered; every rupiah owed is a named row with an age, a payment history, and a cash trail. Stories: 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 99. Kasbon creation from a sale (75) is written by ticket 03's checkout batch; this ticket owns the manual path, the list, the detail, payments, and write-off.

## Scope (in)

- `/kasbon`: header `Kasbon · Rp 385.000 dari 9 pelanggan` with `+ Kasbon manual`; two tabs (`Kasbon`, `Pelanggan`) with `role="tab"`/`aria-controls`; toolbar (customer search, status select `Aktif | Lunas | Dihapuskan`); table grouped per pelanggan — a group header row (nama 13/600 + total sisa 13/600, `th scope="rowgroup"`) with its kasbon rows indented 12px, oldest first, columns PELANGGAN, TELEPON, NOMINAL, SISA, UMUR (days; >30 `warning-ink`, >60 `danger-ink`), AKSI `[Bayar]` opening the 400px payment modal in place; footer `N kasbon aktif`.
- Pelanggan tab: NAMA, TELEPON, OUTSTANDING, KASBON count, `[Lihat kasbon]` → `/kasbon?pelanggan=<id>` (filtered list — no separate route). Empty states `Tidak ada kasbon aktif` / `Belum ada pelanggan`.
- `+ Kasbon manual` modal: pelanggan (search + `+ baru` calling 01's `addCustomer`), nominal, keterangan, optional `jatuh_tempo`; states the fact that no cash moves.
- Payment modal: nominal prefilled with `sisa`, tanggal, preview `Sisa setelah: Rp X`, disabled when `0 < nominal > sisa` with the inline reason, success toast; posts one kas `masuk` and decrements `sisa`.
- `/kasbon/[id]`: header `‹ Kasbon`, pelanggan nama as `h1`, telepon, status pill, `Hapuskan` (aktif only); subtitle `Dibuat 3 Nov 2026 · dari penjualan TP-… · jatuh tempo —`; left: `Riwayat pembayaran` table (TANGGAL, NOMINAL, KAS) with `Belum ada pembayaran.` empty state; right 320px sticky: `Sisa kasbon` 28px, `dari Rp X`, payment form (nominal, tanggal, `Sisa setelah`, `Simpan pembayaran`), `Masuk ke kas otomatis` note. Lunas → success card with the settlement date; dihapuskan → danger card with the reason.
- Write-off dialog: reason (≥8) + typed confirmation of the `sisa` amount formatted; copy must say `Kasbon dihapuskan tanpa mencatat uang masuk.`
- `src/lib/kasbon.ts`: `createKasbon`, `payKasbon` (architecture §4.3, 4 statements, lock-taking assert), `writeOffKasbon`, `listOutstanding`, `getKasbon`, plus `listPelangganOutstanding()` for the Pelanggan tab if the aggregate does not fit `listOutstanding`.
- `src/app/actions/kasbon.ts`: `createKasbon`, `payKasbon`, `writeOffKasbon` — `requireSession()`, documented `revalidatePath` (`/kasbon`, `/kasbon/[id]`, `/kas`, `/`), idempotency key on the payment, `23505` → re-read → `ok: true`.

## Scope (out)

- No sale-side kasbon creation (03's `createSale` S7 writes the row and `sale_id`); do not set `sale_id` from this module.
- No `/pelanggan` route (design §3.3) and no pelanggan de-duplication (architecture §8 Q3).
- No kas entry on manual kasbon creation or on write-off — no money moved either time.
- No editing of a payment, no refund of a payment, no deleting a kasbon.

## Implementation notes

- `listOutstanding()` returns per-pelanggan groups: pelanggan with total `sisa`, kasbon rows with oldest first, `umur = current_date - created_at::date` computed in SQL.
- `payKasbon` order is fixed (architecture §4.3): guarded `FOR UPDATE` assert (`SISA_KURANG`) → decrement with `status = case when sisa - $nominal = 0 then 'lunas' else 'aktif' end` → kas `masuk` `ref_type='kasbon_pelunasan'`, `ref_id = kasbonId` → `kasbon_payments` with the idempotency key. Missing kasbon returns the same `SISA_KURANG` message.
- `createKasbon` writes only `kasbons` (`nominal_awal = nominal`, `sisa = nominal`, `status='aktif'`).
- `writeOffKasbon`: `update kasbons set status='dihapuskan', keterangan = keterangan || ' · ' || $alasan where id = $id and status = 'aktif'`, no kas, no stock. When nothing matches, return `VALIDASI` with `Kasbon tidak ditemukan atau sudah tidak aktif.`
- Reads: one `readBatch` — outstanding groups, pelanggan directory, and (on detail) kasbon + payments + linked sale `no_struk`. Pelanggan search and creation use 01's `listPelanggan(q)` and the `addCustomer` action; do not query `pelanggan` from this module.
- Typed confirmation for write-off compares the formatted `sisa` (`formatRupiah`), so the user types `Rp 180.000`; accept the same string with or without `Rp ` and dots, parsed via `parseRupiah`.

## Acceptance criteria

1. `/kasbon` groups active kasbon per pelanggan, oldest first, with the pelanggan total sisa in the group header and `UMUR` in days coloured by age with the number always visible.
2. Header total equals the sum of every active `sisa` and the active pelanggan count; the same total appears on `/` (story 16) for the same moment.
3. `[Bayar]` opens the modal without navigation, prefills `sisa`, previews `Sisa setelah`, and refuses `nominal > sisa` or `≤ 0` with an inline reason before the server call.
4. A payment writes exactly one `kas_entries` `masuk` (`ref_type='kasbon_pelunasan'`), one `kasbon_payments` row, and reduces `sisa` by exactly `nominal`; at zero sisa the kasbon flips to `lunas` and leaves the active list.
5. Resubmitting the same payment (same idempotency key) posts no second kas entry and no second payment row.
6. `+ Kasbon manual` requires a pelanggan, writes a `kasbons` row with no kas entry and no `sale_id`, and appears in the grouped list immediately after refresh.
7. `+ baru` in the pelanggan combobox creates a pelanggan and selects it without leaving the modal.
8. `/kasbon/[id]` shows the payment history, the sisa, the linked `no_struk` when the kasbon came from a sale, and the payment form only while `aktif`.
9. `Hapuskan` requires a reason ≥8 and the typed `sisa`; on success the status is `dihapuskan`, no kas entry is written, and the danger card explains the write-off.
10. Lunas and dihapuskan kasbon are read-only: no payment form, no write-off action.
11. Pelanggan tab lists every pelanggan with total outstanding and kasbon count; `[Lihat kasbon]` filters the list by that pelanggan.
12. Empty states for both tabs and for an empty payment history; skeletons matching geometry; 1024 and 1440 widths.
13. `npm run build`, `npm run lint` pass.

## Tests

- `npm run build`, `npm run lint`.
- Manual with seed: `/kasbon` → open the active kasbon → pay half → `/kas` shows the masuk → pay the rest → status `lunas` → open the written-off one → confirm read-only.
- SQL: `select sisa, status from kasbons where id=<id>;` after each payment; `select count(*) from kas_entries where ref_type='kasbon_pelunasan' and ref_id=<kasbonId>;` equals the payment count.
- Ticket 11 formalizes as `tests/db/kasbon.test.ts`.

## Notes for the implementer

- Next.js 16: `params`/`searchParams` are Promises. The `pelanggan` filter lives in `searchParams`, not a route segment.
- Payment amounts are money: `integer` rupiah, `parseRupiah` on input, `RUPIAH_MAKS` ceiling. Never `float`.
- `kasbon_payments.tanggal` is a business date from `businessDate()` unless the user picks one; validate `YYYY-MM-DD`.
- The `lunas` flip is a consequence of the decrement in SQL — do not compute the status in TypeScript and send it.
- `aria-live="polite"` on the outstanding total only; payment errors are `role="alert"`.
- Do not add optimistic row insertion after a payment (design §8.4): re-render from the server.
- Tailwind v4: the detail's right column is 320px sticky; the history table scrolls independently.

---
## Amendment 2026-12-14 (authoritative — see architecture.md §9)

- `kasbon_payments.tanggal` is always `businessDate()`; no user-picked date. Reject with `SUDAH_DITUTUP` when today is closed.
- Overpayment (`nominal > sisa`) is rejected with `SISA_KURANG`; never clamped.
- Payment posts `kas masuk` `kasbon_pelunasan` in the same batch.
- Write-off posts no kas row; status `dihapuskan`; appears as its own Laporan line.
