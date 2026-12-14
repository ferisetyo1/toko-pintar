# 11 — Verifikasi (pure calc, DB seams, sale-flow smoke, seed reconciliation)

**Status:** ready-for-agent
**Blocked by:** 03, 05, 06, 07, 08
**Files owned:** `tests/**`

## Goal

The product's promises are executed, not asserted in prose: arithmetic is tested without a DB, every money-moving flow is tested against a real Neon branch in a rolled-back transaction, the sale flow is driven over HTTP once, and the seed proves the ledger and the cash book agree. Stories whose invariants are enforced here: 32 (one sale per intent), 44 (SKU uniqueness is 04's UI, the constraint is 01's — not re-tested), 54 (one kas keluar per kulakan), 63–64 (void reverses and drops out), 65 (void blocked by paid kasbon), 73 (one close per date), 80–81 (payment posts once and settles), plus the test seams in spec `## Testing Decisions`.

## Scope (in)

- `tests/calc.test.ts`: sale totals (subtotal, rupiah discount, percent discount converted once, clamp at subtotal, PPN on `(subtotal − diskon)`, half-up rounding, total), `computeKembalian`, HPP sum, kas running balance over a fixture list, `formatRupiah`/`parseRupiah`/`formatQty`, `dateCompact`/`addDays`/`businessDate` around midnight Jakarta. Pure imports only from `src/lib/sales-checkout.ts`, `src/lib/money.ts`, `src/lib/date.ts`; no DB, no React.
- `tests/db/checkout.test.ts`: two lines → asserts `sales` row, one `sale_lines` per line with frozen `harga_modal`, one `keluar` per line, one kas `masuk` when `dibayar > 0` and none when 0, `no_struk` format, `Σ qty_delta = products.stok`, duplicate `idempotency_key` yields one sale, discount above subtotal rejected, tunai below total rejected, kasbon without pelanggan rejected, kasbon with DP writes `sisa = total − dibayar`.
- `tests/db/void.test.ts`: void restores stock per line, posts one kas `keluar` = `dibayar`, sets `status/void_at/void_alasan`, second void → `SUDAH_VOID`, paid kasbon → `KASBON_SUDAH_DIBAYAR`, unpaid kasbon → `batal`, voided sale excluded from an omzet query while its rows remain.
- `tests/db/kulakan.test.ts` + `tests/db/opname.test.ts`: one `masuk` per line, `harga_modal` refreshed, exactly one kas `keluar` = Σ qty × cost, replay with the same key posts once; opname writes one `koreksi` with `qty_delta = counted − stok` and nothing when the delta is 0.
- `tests/db/kas-close.test.ts`: manual entry posts once per key, running balance equals the cumulative sum, second close of a date rejected.
- `tests/db/kasbon.test.ts`: payment posts exactly one kas `masuk` and reduces `sisa` by the same amount, flip to `lunas` at zero, replay posts once, write-off writes no kas row.
- `tests/http/sale-flow.test.ts`: login with the seeded PIN over HTTP → read one product → `createSale` via the action endpoint (or the page's server action call) → assert the DB facts → `GET /struk/<id>` renders the `no_struk`. Skips with an explicit message when no base URL/env is configured.
- `tests/helpers/db.ts`: one helper that opens a transaction, runs the test body, rolls back (`sql.transaction` + an explicit thrown sentinel, or a `ROLLBACK` through a driver-supported path — see Notes), and a `DATABASE_URL` guard that makes every DB suite `test.skip` with `DB tidak dikonfigurasi: DATABASE_URL kosong`.
- `tests/README.md`: how to run, which branch is safe, why each DB test rolls back.

## Scope (out)

- No test framework, no assertion library, no fixtures library, no truncation of shared tables, no ordering dependency.
- No tests for styling, animation, pixel layout, or Neon availability (spec `## Testing Decisions`).
- No production branch, ever. A throwaway Neon branch per CI run.
- No `package.json` edit (01 owns the `test` script); if the script needs a new path, report it to 01's owner.

## Implementation notes

- Runner is `node --test` (Node 22, native TypeScript stripping). Run: `npm run test` (all) or `node --test tests/db/checkout.test.ts`.
- DB isolation: each test gets its own transaction that ends in rollback. With `@neondatabase/serverless` over HTTP there is no interactive session, so either (a) wrap the module call in a function that accepts an executor and pass a batch whose last statement raises a sentinel error after the assertions are impossible — not viable for assertions — or (b) run the real mutation and delete its rows in `after` in reverse FK order inside a second batch. **Decision:** use (b) — a per-test cleanup batch keyed on the ids the test created (`stock_movements`, `kas_entries`, `kasbon_payments`, `kasbons`, `sale_lines`, `sales`, and restore `products.stok`/`harga_modal` by recomputing from the ledger), executed in `finally`. Record in `tests/README.md` why the HTTP driver forces this shape; it is still isolated because every row is keyed by a UUID the test owns and no other test reads it.
- Assertions use `node:assert/strict`; assert **rows and invariants**, never helper return values or SQL text.
- One test per invariant from the spec's Testing Decisions list. Names read as promises: `void restores one masuk per line and posts one kas keluar`.
- `DATABASE_URL` unset → every DB file calls `t.skip('DB tidak dikonfigurasi')` at the top; the calc suite still runs in CI with no secrets.
- The HTTP test needs a running server and the seeded PIN; document `npm run dev` + `SEED_PIN` (or the seed's documented PIN) in `tests/README.md`. Do not hard-code a production URL.

## Acceptance criteria

1. `npm run test` runs the calc suite with no `DATABASE_URL` and passes; every DB suite skips with the explicit Indonesian/English message and a non-zero exit is not produced by skips alone.
2. With `DATABASE_URL` on a dev branch, all DB suites pass and leave the branch exactly as it was (row counts and `v_stok_rekonsiliasi` unchanged before/after the run).
3. The calc suite covers: rupiah and percent discount, clamp at subtotal, PPN on the post-discount base, half-up rounding, kembalian ≥ 0, `parseRupiah` tolerance, and the Jakarta midnight boundary.
4. Every invariant listed in Scope has exactly one passing test whose failure message names the promise.
5. The sale-flow test proves: one sale, one `keluar` per line, one kas `masuk`, receipt page contains `no_struk`.
6. `v_stok_rekonsiliasi` returns no rows after seed and after every DB test.
7. Kas balance from `kas_entries` equals the seeded daily-close-era expectation and matches what `/kas` shows for the same data (query-level comparison, not a browser test).
8. `npm run build` and `npm run lint` still pass after the test files land.

## Tests

- `npm run test` (no env), then with `DATABASE_URL` set to a dev branch.
- `node --test tests/db/checkout.test.ts` in isolation, twice in a row (idempotent cleanup).
- `npm run build`, `npm run lint`.

## Notes for the implementer

- Node ≥ 22.18 strips TypeScript by default. On 22.x older, prefix with `--experimental-strip-types`; that is a flag, not a dependency. 01 owns the script — ask, do not edit `package.json`.
- `node:test`'s `t.skip` must be called inside the test, not at module scope, if you want a named skip; module-scope `test.skip(...)` for a whole file is acceptable and clearer.
- Do not open a `pg` client or add `pg`, `postgres`, or `@electric-sql/pglite`: `@neondatabase/serverless` is the only client.
- Cleanup order matters (FKs): payments → kas → movements → lines → sales → kasbons → products/users you created. Restore `products.stok` from `SUM(qty_delta)` rather than the old literal, so a bug is caught, not hidden.
- A test that passes when its assertion is deleted is a defect; assert at least one row count and one money value per flow.
- Keep the suite under a minute of round trips: each test should be 1 read batch + 1 mutation batch + 1 cleanup batch.

---
## Amendment 2026-12-14 (authoritative — see architecture.md §9)

- Add these tests: net cash posting (`kas masuk = total` for tunai, none for qris), duplicate `produk_id` rejected, kasbon DP above total rejected, kasbon payment above sisa rejected, negative stock blocked by default and allowed when the toggle is on, void after close rejected while the closure row stays unchanged, `computeSaleTotals` equals the stored totals for the same inputs (JS ? SQL), member receipt text + `waHref` phone normalization.
- DB suites must start with `v_stok_rekonsiliasi` empty and end with a row-count snapshot compare; cleanup in `finally` is the only isolation available on the HTTP driver.
