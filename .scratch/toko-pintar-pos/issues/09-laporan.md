# 09 — Laporan

**Status:** ready-for-agent
**Blocked by:** 01
**Files owned:** `src/app/(app)/laporan/page.tsx`, `src/app/(app)/laporan/loading.tsx`, `src/app/(app)/laporan/_components/**`, `src/lib/reports.ts`

## Goal

Omzet, HPP, laba, top produk, payment split, stock value, and the cash summary for any day/week/month range — one screen that agrees with `/kas` and `/` and never counts a void. Stories: 85, 86, 87, 88, 89, 90, 91, 99.

## Scope (in)

- `/laporan`: header `Laporan` + range chips (`Hari ini`, `7 hari` default, `Bulan ini`, `Kustom` with two date inputs in the top bar) and the resolved range subtitle `8–14 Des 2026`.
- KPI strip: Omzet, HPP, Laba, Margin %, Trx — 72px cells with vertical dividers, values 28px tabular.
- `Per hari` table: TANGGAL, OMZET, HPP, LABA, TRX, bar (`BarRow`, `primary-soft` track, value printed), `tfoot` total row (`th scope="row"`), grouped by day / week / month per the selection.
- `Top produk` panel with a `qty | omzet` 28px segmented toggle and `BarRow`s (top 10), and `Metode pembayaran` panel with amount and share % for tunai/qris/transfer/debit/kasbon.
- `Stok` panel (nilai modal, nilai jual, potensi margin) from 01's `nilaiStok()`, and `Kas` panel (saldo akhir, masuk, keluar) for the same range — the same numbers `/kas` shows (story 90).
- Footnote stated once: `Transaksi void tidak dihitung.`
- Empty range: zeroed KPI strip, each table renders its own `EmptyState` (`Tidak ada penjualan pada rentang ini`), no error.
- Section-level error with a retry button in Indonesian if a query fails.
- `src/lib/reports.ts`: `laporan({ from, to, groupBy })` returning the per-period series, totals, top produk (qty and omzet), method split, kas summary, and `nilaiStok`; every `sales` read filtered `status='selesai'`; every sum `::bigint` serialized as a string.

## Scope (out)

- No writes, no `revalidatePath`, no exports (CSV/PDF are out of scope).
- No chart library; only the shared `Sparkline`/`BarRow` primitives from 01.
- No per-product profitability report and no stock-loss report beyond `nilaiStok`.
- Written-off kasbon as a loss is explicitly **not** a figure here (architecture §8 Q1 is unresolved); do not invent one.

## Implementation notes

- Grouping: day = `tanggal`; week = `date_trunc('week', tanggal)` (ISO, Monday); month = `date_trunc('month', tanggal)`. Group in SQL, label in TS via `formatTanggal`.
- HPP = `Σ sale_lines.harga_modal × qty` joined to `selesai` sales in range — never recomputed from current product cost.
- Laba = `Σ total − Σ HPP`; margin = `round(laba / omzet × 1000) / 10` with one decimal, `—` when omzet is 0.
- Method split from `sales.metode` with count and `SUM(total)`; percentages sum to 100 by construction (round the largest remainder if needed — one documented rule, not ad hoc).
- Kas summary: reuse the derived-balance expression (`masuk`, `keluar`, `net`) over `tanggal` in range plus the balance carried in; the `saldo akhir` must equal `/kas`'s aside for the same end date.
- One `readBatch` with 6 statements (architecture §6 `/laporan` row). `nilaiStok` comes from 01 and is not duplicated.
- Ranges are `tanggal` bounds; `Kustom` validates `from <= to` and caps the span at 366 days with an Indonesian message.

## Acceptance criteria

1. `/laporan` with the `7 hari` preset renders the five KPIs matching a hand-computed SQL check against the seeded data.
2. Changing the preset changes every panel consistently and the resolved range subtitle; `Kustom` accepts two dates and rejects `from > to`.
3. `Per hari` lists one row per period in range (zero-sale days included for `Hari ini`/preset days), the bar length is proportional to the maximum, and the `tfoot` totals equal the KPI strip.
4. `Top produk` toggles between `qty` and `omzet` and shows the top 10 for the range.
5. The method split covers all five methods and its amounts sum to the omzet for the range.
6. `Kas` panel `Saldo akhir` equals `/kas`'s saldo for the same end date, and `Masuk`/`Keluar` equal the range sums (story 90).
7. `Stok` panel values equal `/stok`'s three value strips for the same moment.
8. A voided sale never appears in any figure: void one seeded sale and every number drops by exactly its omzet and HPP, its lines vanish from `Top produk`, and the footnote is visible (story 91).
9. An empty range renders zeros plus one empty state per table, with no NaN, no `undefined`, and no error.
10. A forced query failure shows `role="alert"` copy with a retry that re-renders the section.
11. Skeleton matches the KPI + table geometry; 1024 and 1440 widths, no horizontal scroll, bar colour never the only signal.
12. `npm run build`, `npm run lint` pass.

## Tests

- `npm run build`, `npm run lint`.
- Manual: seeded branch → `/laporan` 7 hari → switch to Bulan ini → Kustom with the seeded span → toggle Top produk → compare `/kas` and `/stok` numbers → void a sale on `/transaksi` → return and confirm the deltas.
- SQL cross-check: `select sum(total), sum(total - hpp) from (select s.total, sum(l.harga_modal*l.qty) hpp from sales s join sale_lines l on l.sale_id=s.id where s.status='selesai' and s.tanggal between $1 and $2 group by s.id, s.total) x;` must match the KPI strip.

## Notes for the implementer

- Next.js 16: read `from`, `to`, `group` from the awaited `searchParams`; default the range server-side from `businessDate()` so a bare `/laporan` is always the same answer.
- Money is integer rupiah in the DB; aggregates are `bigint` strings — parse once at the page boundary and pass numbers to `Money`/`BarRow`.
- Never group by casting `created_at`; `tanggal` is the only day bucket (architecture §2).
- Sort column maps are fixed constants if you implement sorting; no dynamic identifier interpolation anywhere.
- Tailwind v4: bars are `style={{ width: `${pct}%` }}` — the only allowed inline style besides sparkline coordinates.
- Do not add `noStore()`; the session cookie already makes the route dynamic.

---
## Amendment 2026-12-14 (authoritative — see architecture.md §9)

- `nilaiStok()` is imported from `src/lib/products.ts` (ticket 01); do not recreate it in `reports.ts`.
- The kas section reports the drawer balance (sum of `kas_entries`), not revenue.
- Add one line: `Piutang dihapuskan` (sum of kasbons with status `dihapuskan` in range) so laba is explainable.
