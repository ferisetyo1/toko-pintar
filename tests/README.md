# Test suite

`npm run test` runs `node --test` over `tests/**/*.test.ts`. Node 22 strips the
TypeScript itself, so there is no test framework, no assertion library, and no
new dependency: `node:assert/strict` plus `node:test` only.

```
tests/
  calc.test.ts            pure arithmetic — runs everywhere, no secrets
  db/checkout.test.ts     sale posting: lines, ledger, cash, debt, rejection paths
  db/void.test.ts         void reversal, guards, close interaction
  db/kulakan.test.ts      purchase posting and replay
  db/opname.test.ts       stock correction
  db/kas-close.test.ts    manual cash entries and the daily close
  db/kasbon.test.ts       debt payments and write-off
  db/users.test.ts        email lookup, unique email/name, password hashing, last-owner invariants
  db/catalog.test.ts      barcode uniqueness/search/trim, bundle stock, component ledger & void
  db/promos.test.ts       promo CRUD, active window, member/minimum/cap rules, sale snapshot
  http/sale-flow.test.ts  one sale driven over HTTP against a running server
  helpers/ts.ts           lazy module loader (and the `.ts` resolve hook)
  helpers/resolve-ts.mjs  adds `.ts` when an extensionless `src/lib` import fails
  helpers/db.ts           DB guard, cleanup, snapshots, fixtures
```

## Running

```powershell
# CI without secrets: calc suite passes, every DB/HTTP test skips, exit 0.
$env:DATABASE_URL=''; npm run test

# Against a dev branch (DATABASE_URL and AUTH_SECRET come from .env.local):
node --env-file=.env.local --test "tests/db/*.test.ts"

# One file, repeatedly — proves the cleanup is idempotent:
node --env-file=.env.local --test tests/db/checkout.test.ts
```

Every DB suite skips with `DB tidak dikonfigurasi: DATABASE_URL kosong` when
`DATABASE_URL` is unset; a skip never fails the run.

**Never point `DATABASE_URL` at production.** The DB tests write real rows to the
database they are given (they delete them again) and they briefly flip the shop's
`app_settings` row. Use a throwaway Neon branch seeded with `npm run db:seed`;
`db/setup.mjs` refuses a branch that already has more sales than the seed
expects, so a shared branch with live data is not safe.

The whole DB suite takes roughly 35 s and runs files in parallel processes.

## Why cleanup, not rollback

`@neondatabase/serverless` talks to Neon over HTTP. There is no interactive
session, so there is no `BEGIN … ROLLBACK` to wrap a test in (ticket 11 decision
(b): either the assertions cannot see the writes, or the writes must be undone).

Each test therefore:

1. generates ids with `crypto.randomUUID()` and creates its own products and
   customers (or borrows a seeded product through `run.pakaiProduk`);
2. runs the real lib function — the same batch the app runs;
3. in `finally`, deletes exactly those ids in FK order:
   `kasbon_payments → kas_entries → kasbons → stock_movements → sale_lines →
   sales → kas_closures → (seeded products: stock recomputed from the remaining
   ledger) → pelanggan → products`.

Cleanup is a single `runBatch` (one transaction), so a failure cannot leave half
a deletion. Nothing truncates a table, nothing asserts on an unfiltered global
count, and no two tests share a key.

## What the helper guarantees

`withCleanup(nama, fn)` takes a snapshot before the test and compares it after
cleanup:

- `count(*)` for the eight seeded tables, bounded by `created_at < T0` — the line
  between the seed and this file's first test, so a neighbouring file running in
  parallel cannot move it;
- `count(*)` from `v_stok_rekonsiliasi where selisih <> 0` — must be 0, i.e. the
  stock cache equals its ledger after every test;
- the cash book's net (`SUM(kas_entries)`) over rows older than `T0`;
- the test's own row counts, which must all be 0 after cleanup.

`doc_counters` is deliberately not compared: a sale legitimately advances today's
`no_struk` counter, and rolling that back would break the next sale.

Shop-wide settings are read, flipped inside `try`, and restored in `finally` by
`withPengaturan`, which also holds a cross-process lock file
(`%TEMP%/toko-pintar-uji.lock`). The lock is what stops the PPN toggle in one file
from changing the total another file is asserting, and what stops a test from
closing the day while another posts cash. Tests that must not overlap the close
(`voidSale`, `payKasbon`, `addKasEntry`, `closeKas`, any sale asserting an exact
total) run inside `denganKunci`.

## HTTP sale-flow smoke test

It needs a running app and the seeded owner account:

```powershell
npm run dev
$env:BASE_URL='http://localhost:3000'
$env:TEST_EMAIL='pemilik@toko.local'        # the seeded owner email
$env:TEST_PASSWORD='123456'                 # the seeded owner password
node --env-file=.env.local --test tests/http/sale-flow.test.ts
```

It logs in through the server-action endpoint, reads `/produk`, posts
`createSale` for one seeded product, checks the sale, its `keluar`, its `kas
masuk` and the product's stock in the DB, then opens `/struk/<id>` and asserts the
`no_struk` is on the page. The action ids are build hashes, so they are read at
runtime from the `createServerReference("<id>", …, "<name>")` call in the page's
own JS chunks — nothing is hard-coded, and no production URL is assumed.

Without `BASE_URL`/`TEST_EMAIL`/`TEST_PASSWORD` (or without `DATABASE_URL`) the test skips with an
explicit message.

## Known gaps

- `normalizePhone` documents "Indonesian mobile only" but accepts any `0…`
  number of 10–15 digits, so a landline (`021-555-1234`) becomes `62215551234`.
  The test asserts today's behaviour; tightening it is a product decision.
- The drawer (`SUM(kas_entries)`) is not compared to a fixed number in the DB
  suite: files run in parallel and each posts cash. `withCleanup` proves the
  shop-wide net returns to its prior value, and `npm run db:verify` checks the
  cross-screen identity on a quiet database.
- The HTTP test covers one sale, one product, one payment method. It is a smoke
  test for the action plumbing; the money invariants live in `tests/db`.
- `next build` type-checks the tests. `tsconfig.json` therefore sets
  `allowImportingTsExtensions` (tests import `x.ts` directly, which Node needs).
