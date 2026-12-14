# 07 — Kas (buku kas, entri manual, saldo berjalan, tutup buku)

**Status:** done
**Blocked by:** 01
**Files owned:** `src/app/(app)/kas/page.tsx`, `src/app/(app)/kas/loading.tsx`, `src/app/(app)/kas/_components/**`, `src/lib/kas.ts`, `src/app/actions/kas.ts`

## Goal

The owner can read the drawer at any date, record non-sale cash, and close the day once with the discrepancy stored. Stories: 67, 68, 69, 70, 71, 72, 73, 74, 99. Story 74's single number is shared with `/` (ticket 02) and `/laporan` (ticket 09) — same expression, same result.

## Scope (in)

- `/kas`: header `Kas · <tanggal>` with `+ Kas masuk` / `+ Kas keluar`; toolbar (range chips Hari ini / 7 hari / Bulan ini, Arah select, Kategori select); table (WAKTU, KETERANGAN, SUMBER, MASUK, KELUAR, SALDO) with `SALDO` = running balance after each row, right-aligned, 600 weight; direction colour only on the amount column with `—` in the other (`success-ink` masuk, `danger-ink` keluar); pagination 50; empty state `Belum ada mutasi kas`. Sticky 300px aside: `Saldo Rp X` (`28px`, `dihitung` label) and the `Tutup buku` control.
- Manual entry modal (440px): segmented `Masuk | Keluar`, kategori select (`modal`, `listrik`, `sewa`, `gaji`, `prive`, `lain-lain`, `koreksi_manual`), nominal, keterangan; no edit affordance afterwards; success toast states `Entri kas tidak bisa diubah. Koreksi dengan entri lawan.`
- Close dialog (440px): read-only `saldo_tercatat`, `saldo_fisik` input, live `selisih`, `catatan` required when `selisih != 0` (min 8); after closing, the aside becomes a read-only card `Tutup buku · selisih Rp −5.000` with a `Lihat catatan` expander and a disabled button.
- `src/lib/kas.ts` per architecture §1: `addEntry`, `balance(at?)`, `listEntries(f)` (returns `saldoAwal` for the page so the first row's saldo is correct), `summary(from, to)`, `closeDay`. Running balance is `SUM(CASE arah WHEN 'masuk' THEN nominal ELSE -nominal END) OVER (ORDER BY tanggal, created_at, id)`, seeded with the balance before the window (`saldoAwal`).
- `src/app/actions/kas.ts`: `addKasEntry` and `closeKas` with `requireSession()`, documented `revalidatePath` (`/kas`, `/`), the `idempotencyKey` on manual entries, `23505` → re-read → `ok: true`, and `SUDAH_DITUTUP` translation.

## Scope (out)

- No update or delete path for `kas_entries` — the correction path is an opposite entry (story 70). Do not add one "for convenience".
- No entry creation from sales, voids, kulakan, or kasbon payments: those modules write their own kas rows in their own batches (03, 06, 01, 08).
- No cash-flow forecasting, no category management UI (the category set is fixed in this module), no export.

## Implementation notes

- Reads use one `readBatch`: entries with the window function + the closure of the open date (`select * from kas_closures where tanggal = $t`) + the balance for the aside.
- `balance()` is used by 02/09 conceptually, but they keep their own SQL to stay parallel-safe; the **expression** must be identical. If you change it here, note it in the ticket so 12's verification pass can reconcile all three screens.
- `saldo_tercatat` at close = `SUM(...)` where `tanggal <= $tanggal` (architecture §4.6), `::bigint`, stored as bigint; `selisih = saldo_fisik − saldo_tercatat` is computed in SQL, not in TS.
- `closeDay` relies on `kas_closures_tanggal_key`; a duplicate raises `23505` → `SUDAH_DITUTUP` → the UI shows `Buku hari ini sudah ditutup` and re-renders the closed card.
- Range chips are presets over `tanggal`; `Kustom` may be omitted here (design §6.12 shows three presets only) — with three presets there is no date-input pair to build.
- Amounts are text inputs with `parseRupiah`; `nominal > 0`, `≤ RUPIAH_MAKS`.
- Kategori filter values come from the fixed set plus whatever exists in the data (`select distinct kategori`), so seeded `kulakan`/`penjualan`/`void` categories are filterable.

## Acceptance criteria

1. `/kas` lists seeded entries with source labels (`penjualan`, `kulakan`, `kasbon_pelunasan`, `void`, `manual`), masuk/keluar amounts, and `—` in the empty direction column.
2. `SALDO` on every row equals the cumulative sum up to that row including the pre-window balance, and the aside `Saldo` equals the last row's saldo.
3. The aside saldo equals `/`'s kas stat card and `/laporan`'s `Saldo akhir` for the same dataset (story 74).
4. `+ Kas masuk` / `+ Kas keluar` write exactly one `kas_entries` row with the chosen kategori, nominal, keterangan, `ref_type='manual'`, and the generated idempotency key; a resubmit with the same key creates no second row.
5. No UI path can edit or delete an existing entry; the toast explains the opposite-entry correction.
6. Filters (range, arah, kategori) compose, live in the URL, and keep the running balance correct — the balance must not restart at the first visible row.
7. `Tutup buku` shows `saldo_tercatat`, requires `saldo_fisik`, computes `selisih` live, and requires `catatan` (≥8) when `selisih != 0`.
8. Closing stores one `kas_closures` row with `selisih = saldo_fisik − saldo_tercatat`; a second close of the same date fails with `SUDAH_DITUTUP` and the aside shows the closed state with the stored values.
9. A short drawer (`saldo_fisik` below recorded) renders a negative `selisih` in the danger tone, with the number visible (not colour-only).
10. Empty database: `Belum ada mutasi kas` with the aside showing `Rp 0` and an enabled close button.
11. Skeleton matches the table geometry; 1024 and 1440 widths, no horizontal scroll.
12. `npm run build`, `npm run lint` pass.

## Tests

- `npm run build`, `npm run lint`.
- Manual with seed: read saldo → add a manual `keluar` 150.000 `listrik` → saldo drops by exactly that → attempt a second close on a closed date → close an open date with a −5.000 difference and a note.
- SQL: `select sum(case arah when 'masuk' then nominal else -nominal end) from kas_entries;` must equal the aside; `select count(*) from kas_closures where tanggal = current_date;` ≤ 1.
- Ticket 11 formalizes the running-balance and close invariants as `tests/db/kas-close.test.ts`.

## Notes for the implementer

- Next.js 16: `searchParams` is a Promise; the page reads `from`/`to`/`arah`/`kategori`/`page` from it.
- The running balance must be computed in one query with `saldoAwal` prepended; a per-row `SUM` subquery is the wrong shape and will not paginate correctly.
- `kas_closures` money columns are `bigint`; serialize as strings and parse once. Never cast them to `integer`.
- Server actions: `requireSession()` first; never trust a `tanggal` from the client for the close beyond validating it is `YYYY-MM-DD` — the server may also default it to `businessDate()`.
- Do not add `noStore()`; the route is dynamic via the session cookie.
- Tailwind v4: the aside is `sticky top-0` inside a two-column grid `minmax(0,1fr) 300px`; the table column scrolls, the aside does not.

---
## Amendment 2026-12-14 (authoritative — see architecture.md §9)

- The kas book is the **drawer**: sum of `kas_entries` only. Label it `Saldo kas (laci)`; QRIS/transfer/debit never appear here (they are in Laporan's metode split).
- Close uses that same sum as `saldo_tercatat`; `selisih = dihitung - saldo_tercatat`.
- Manual entries and reversals post on `businessDate()` and are rejected with `SUDAH_DITUTUP` when that date already has a closure.

---
## Implementation notes

**Files**

- `src/lib/kas.ts` — module.
- `src/app/actions/kas.ts` — `addKasEntry`, `closeKas`.
- `src/app/(app)/kas/page.tsx` — server page, filters from `searchParams`.
- `src/app/(app)/kas/loading.tsx` — table-geometry skeleton.
- `src/app/(app)/kas/_components/kas-view.tsx` — header, toolbar, ledger, aside.
- `src/app/(app)/kas/_components/kas-entry-modal.tsx` — 440px manual entry.
- `src/app/(app)/kas/_components/kas-close.tsx` — tutup buku card, confirm dialog, last-7 table.

**Exports (`src/lib/kas.ts`) — ticket 09/11 may reference these**

```ts
KATEGORI_MASUK: readonly string[]          // penjualan, kasbon, modal, lainnya
KATEGORI_KELUAR: readonly string[]         // penjualan, kulakan, operasional, prive, kasbon, lainnya
listKasEntries(f: KasFilter): Promise<{ rows: KasRow[]; total: number }>
kasBalance(): Promise<string>              // drawer = SUM(kas_entries), bigint string
summary(from, to): Promise<{ masuk; keluar; net; saldoAwal; saldoAkhir }>   // all bigint strings
getClosure(tanggal): Promise<KasClosure | null>
listClosures(limit?: number): Promise<KasClosure[]>
closeKas({ tanggal, dihitung, catatan? }): Promise<KasClosure>
addKasEntry({ arah, kategori, nominal, keterangan, idempotencyKey }): Promise<KasRow>
findKasEntry(idempotencyKey): Promise<KasRow | null>
kasOverview(f: KasFilter, tanggal): Promise<KasOverview>   // one readBatch for /kas
```

Types: `KasArah`, `KasRefType`, `KasRow`, `KasFilter`, `KasList`, `KasClosure`, `KasSummary`, `KasOverview`.

**Decisions worth knowing**

- Running balance: `awal` (sum of everything `< from`) plus `SUM(CASE … END) OVER (ORDER BY created_at, id)` over the window `[from, to]`; filters and paging are applied outside the window, so a filter never restarts the balance. `saldoAwal` is therefore seeded in SQL and is **not** a separate return value of `listKasEntries` (deviation from the pre-amendment sketch; the page cannot drift).
- `closeKas` enforces "catatan ≥ 8 when selisih ≠ 0" with `tp_assert` inside the same batch as the insert, so no read-then-write window exists. `selisih` is `dihitung - saldo_tercatat` computed in SQL, matching the table's check constraint.
- `addKasEntry` asserts `not exists (kas_closures for businessDate())` in the same batch; a duplicate idempotency key is re-read by the action and returned as `ok: true`.
- Footer totals are the **unfiltered range** totals (`masuk`, `keluar`, drawer at `to`), so they tie to `/laporan` and the aside even when an arah/kategori/search filter is on. The label says `Total <from> – <to>`.
- Manual kategori sets follow the 2026-12-14 brief (keluar: penjualan/kulakan/operasional/prive/kasbon/lainnya; masuk: penjualan/kasbon/modal/lainnya). They are server constants; the client receives them as props, so there is one source of truth.
- The drawer expression is the one in §9.1. `/`, `/kas` and `/laporan` must keep it identical (ticket 12 reconciliation).
- Toast: `Kas tercatat` + `Entri kas tidak bisa diubah. Koreksi dengan entri lawan.` (6 s). No update/delete path exists.

**Checks**

- `npx tsc --noEmit` — clean.
- `npx eslint "src/app/(app)/kas" src/lib/kas.ts src/app/actions/kas.ts` — clean. (`npm run lint` still reports only other tickets' files.)
- Read-only SQL against the dev branch: 494 rows of Nov 1–Dec 14, every row's `saldo` equals the cumulative sum including the pre-window balance (0 mismatches), page 2 keeps the balance, `saldo` = `summary.saldoAkhir` = `SUM(kas_entries)` = 25.592.100.
- Rolled-back write shapes: manual insert, close insert, short-note-with-difference → `app:VALIDASI`, second close of a date → `kas_closures_tanggal_key` (`SUDAH_DITUTUP`); row counts before/after identical.

