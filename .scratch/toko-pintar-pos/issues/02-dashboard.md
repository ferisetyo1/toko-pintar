# 02 — Dashboard

**Status:** ready-for-agent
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
