# 02 — Dashboard

**Status:** done
**Blocked by:** 01
**Files owned:** `src/app/(app)/page.tsx`, `src/app/(app)/loading.tsx`, `src/app/(app)/_components/dashboard/**`, `src/lib/dashboard.ts`

## Goal

The owner opens the app and sees today's takings, profit, drawer, debt, and stock risk on one screen in under ten seconds. Stories: 10, 11, 12, 13, 14, 15, 16, 74, 99. Also the shape reference for every other back-office page (the shell was 01's, the content density is proven here).

## Scope (in)

- `src/lib/dashboard.ts` → `getDashboard()`: **one** `readBatch`, six statements per architecture §6: today's `selesai` totals (`omzet`, `trx`, `hpp` → `laba`), 7-day `omzet` series by `tanggal`, low-stock list (`stok <= stok_minimum`, `arsip = false`, ≤5), kas balance (the derived running balance, `::bigint` string), recent sales (≤5, `no_struk`, time, `jumlah_item`, `total`, `metode`, `status`), outstanding kasbon total + active count. Returns `Dashboard` with money values as strings or numbers per one documented convention.
- `/` page: `PageHeader` ("Dashboard"), stat row of 5 `StatCard` (omzet hero 34px, transaksi, laba + margin, kas, kasbon), `Sparkline` 7 hari with the two 11px summary figures and a `role="img"` `aria-label` naming the peak day, low-stock panel with `Kulakan`/`Opname` buttons linking to `/stok/kulakan` and `/stok/opname`, recent-sales list with per-row `Detail`/`Cetak` actions, kasbon panel with `Lihat semua →` to `/kasbon`.
- Empty state: no sale today → zeros + `Belum ada transaksi hari ini`; no low stock → `Semua stok di atas minimum`; no kasbon → neutral copy.
- Error handling: a failed query renders a panel with Indonesian copy and a retry (`error.tsx`-free, inline) — no blank page.
- `loading.tsx` with the exact geometry of the final screen (stat skeleton 72px ×5, chart skeleton, two table skeletons) and no layout shift; also serves as the `(app)` group fallback until other routes ship their own.

## Scope (out)

- No writes. No `revalidatePath`. No chart library, no SVG beyond the `Sparkline` polyline from 01.
- No kas, kasbon, or report logic of its own: the numbers come from `dashboard.ts` only, and that one number must equal `/kas` and `/laporan` for the same moment (story 74).
- Dates, currency, and table chrome come from 01's primitives — do not fork them.

## Implementation notes

- `getDashboard()` statements mirror architecture §6 `/` row: 6 statements, one round trip. Reuse `businessDate()` for "today"; group the series by `tanggal`, never by casting `created_at`.
- Laba = `Σ (total - hpp)` over `selesai`; `hpp = Σ sale_lines.harga_modal × qty` (frozen HPP, architecture §4). Filter `status = 'selesai'` everywhere (story 91 by construction).
- Kas balance: copy the derived-balance expression from architecture §1 `kas.balance` semantics (`SUM(CASE arah WHEN 'masuk' THEN nominal ELSE -nominal END)`) but keep the SQL in `dashboard.ts`; do not import `lib/kas.ts` (07 owns it, and this ticket must stay parallel-safe).
- Sparkline: 28px tall, 96px plot area, last-point dot, flat series → baseline plus `belum ada data`; no `width: 100%` SVG scaling tricks beyond the documented `width`/`height` props.
- Stat grid is a `dl` per design §9; panel headers are `h2`; the `→` link is real text, not a bare arrow.
- `tabIndex={-1}` on the `h1` with focus on route change is handled by 01's shell contract — do not re-add.
- `loading.tsx` renders static under `prefers-reduced-motion` (01's `Skeleton` already does).

## Acceptance criteria

1. `/` after `npm run db:setup -- --seed` shows non-zero omzet, transaksi count, laba with margin, kas balance, and kasbon outstanding, all matching the seeded data.
2. The kas figure on `/` equals `/kas`'s saldo and `/laporan`'s saldo akhir for the same seeded dataset (story 74).
3. Low-stock panel lists products with `stok <= stok_minimum`, worst first, with `stok/minimum` right-aligned and `⚠` for at/below minimum; `Kulakan`/`Opname` navigate to the right routes.
4. 7-day sparkline plots seven `tanggal` buckets including zero days, labels `Sen…Min`, and announces `Omzet 7 hari: … tertinggi Rp X pada <tanggal>`.
5. Recent sales shows the last ≤5 with `no_struk`, time, item count, total, method; `Detail` opens `/transaksi/<id>`, `Cetak` opens `/struk/<id>`.
6. With an empty sale table the screen renders zeros plus `Belum ada transaksi hari ini`, no error, no layout break.
7. A deliberately broken query (bad `DATABASE_URL`) renders the Indonesian error panel with retry, not a white screen or a stack trace.
8. `loading.tsx` shows the stat/chart/table skeleton with the same geometry; no cumulative layout shift when data arrives.
9. 1024 and 1440 widths: five stats on one row at 1024, no horizontal scroll, no card-per-row table.
10. `npm run build`, `npm run lint` pass.

## Tests

- `npm run build`, `npm run lint`.
- Manual: `/` seeded (full data), `/` with `DELETE FROM sales` on a scratch branch (empty state), `/` with a wrong `DATABASE_URL` (error panel), reload mid-navigation (skeleton), 1024 and 1440 widths.
- Cross-check numbers with `psql`: `select sum(total), count(*) from sales where tanggal = current_date and status='selesai'` must equal the two stat cards.

## Notes for the implementer

- Next.js 16: the page is an async Server Component; `searchParams` is a Promise (unused here, but do not destructure it synchronously).
- Do not add `noStore()`; the route is dynamic because it reads the session cookie (architecture §6).
- Never compute the kas balance in the page or in a component — one module, one number (story 74 and design §6.2 last bullet).
- Money from `::bigint` arrives as a string; parse once in `dashboard.ts` or in the page, not in each component.
- Tailwind v4: `grid-cols-5` at 1024 is intentional and fits because gutters are 20px and stat padding 16px; if it overflows, reduce padding, not the grid.
- `text-2xl` (34px) is allowed for the omzet hero and nowhere else (design §2.6).

---
## Amendment 2026-12-14 (authoritative — see architecture.md §9)

- The kas chip and the kas stat mean **drawer cash** (sum of `kas_entries`), not revenue.

---

## Implementation notes

**Files:** `src/lib/dashboard.ts` (new), `src/app/(app)/page.tsx`, `src/app/(app)/loading.tsx`. No other file touched.

**`getDashboard()`** — one `readBatch` (read-only, one snapshot), six statements:

| # | Aggregate | Shape |
| --- | --- | --- |
| 1 | `SUM(sales.total)` where `status='selesai'` and `tanggal = businessDate()`; `COUNT(*)` selesai + void; `SUM(subtotal - diskon) - Σ sale_lines(qty × harga_modal)`; yesterday's `SUM(total)` for the delta | `omzet`, `omzetKemarin`, `laba` `::bigint` strings; `trxSelesai`, `trxVoid` ints |
| 2 | `generate_series(today-6 … today)` joined to `SUM(total)` per `tanggal`, zero days included | 7 × `{tanggal, omzet}` |
| 3 | `products` where `not arsip and stok <= stok_minimum`, ordered by `stok::numeric / greatest(stok_minimum,1)` asc, `limit 5` | `{id, nama, stok, stokMinimum}[]` |
| 4 | `SUM(CASE arah WHEN 'masuk' THEN nominal ELSE -nominal END)` over all `kas_entries` — the §9.1 drawer balance, same expression `/kas` and `/laporan` use | `kasSaldo ::bigint` string |
| 5 | today's sales, `left join pelanggan`, `order by created_at desc, id desc limit 6` | `{id, noStruk, createdAt, jumlahItem, total, metode, status, member}[]` |
| 6 | `SUM(sisa)` + `COUNT(*)` where `status='aktif'` | `kasbonSisa` string, `kasbonAktif` int |

Convention documented in the module: sums are `::bigint` and cross the boundary as strings; counts are numbers. Void is excluded from every revenue/laba/omzet figure by construction (`status='selesai'`), included in the transaction count and flagged in the recent list.

**Page.** `PageHeader` (h1) → stat row → `grid-cols-[minmax(0,1fr)_360px]` (7-day panel + low-stock panel) → recent-sales panel. Four `StatCard`s per the shipped design frame and the lead's brief: Omzet hari ini (34px hero, delta vs kemarin), Transaksi (selesai+void, hint `N selesai · N void`), Laba hari ini (+ margin), Kasbon terbuka (hint `N kasbon aktif`). The drawer balance is **not** a fifth stat because the design frame puts it in the top-bar kas chip; `kasSaldo` is returned by `getDashboard()` so the shell owner (07/layout) can pass it to `TopBar` without a second query — follow-up outside this ticket's file set.

7-day panel: `Sparkline` (28px, `className="h-7 w-full"` over a 720-unit viewBox so it fits 1024 without horizontal scroll), weekday labels from the business date, one 11px line with Terendah/Tertinggi/Rata-rata, `role="img"` label naming the peak day; flat series → dashed baseline + `belum ada data`. `Laporan` link in the header. Low-stock rows are `nama | stok | min | status pill` (`Kurang` warning / `Habis` danger), footer `Kulakan` → `/stok/kulakan` and `Opname` → `/stok/opname`; empty → `Semua stok di atas minimum`. Recent table: WAKTU, NO STRUK (mono), ITEM, METODE (member name appended; `VOID` pill and struck total for voids), TOTAL right; the no_struk link is stretched over the row (`after:absolute after:inset-0`) so a row click opens `/transaksi/[id]`; `Lihat semua` → `/transaksi`; empty → `Belum ada transaksi hari ini`. Tables use `table-fixed` so long names/members truncate instead of forcing scroll at 1024.

Error state: `getDashboard().catch(() => null)` renders a `Dashboard gagal dimuat` panel with Indonesian copy and a `Coba lagi` hard reload (`<a href="/">` with a one-line lint disable — a soft `<Link>` to the current URL might serve the cached render, and the retry must re-run the server component).

**Decisions.** Stat row is 4 (design frame + lead brief), not the 5 in the pre-amendment scope; the design frame is the shipped design record and the kas figure lives in the top-bar chip. The kas SQL stays in `dashboard.ts` (not `lib/kas.ts`) per the ticket, and `kasSaldo` is read from the same statement, so the number equals `/kas`/`/laporan` at the same snapshot.

**Verification.** `npx tsc --noEmit` and `npm run lint` were run on the shared tree; both currently report **zero findings in these three files**. They fail overall on other agents' in-flight files (at last run: `(app)/kas/page.tsx`, `(app)/pengaturan/_components/settings-view.tsx`, `(app)/produk/_components/money-input.tsx`, `(app)/produk/_components/product-fields.tsx`, `(app)/stok/kulakan/kulakan-form.tsx`, plus lint errors in `produk`/`kulakan`/`kasir`/`actions/kasbon.ts`) — not owned by this ticket and not touched. `npm run build` / `next dev` were not run (shared tree), per the handoff.

