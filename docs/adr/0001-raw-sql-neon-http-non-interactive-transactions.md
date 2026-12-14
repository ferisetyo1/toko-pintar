# 0001 — Raw SQL on the Neon HTTP driver, with non-interactive transactions

**Status:** accepted
**Date:** 2026-12-14
**Related:** `.scratch/toko-pintar-pos/architecture.md` §1, §4

## Context

Toko Pintar is one Postgres database (Neon, provisioned through the Vercel
Marketplace) behind one Next.js App Router deployment on Vercel. The data model is
small (12 tables), the queries are aggregate-heavy (omzet, HPP, running kas
balance) and the write paths have hard invariants (stock cache = ledger, one kas
entry per sale, no double-post on retry).

`@neondatabase/serverless` in HTTP mode is the only driver we ship: it needs no
connection pool, works per request, and is already a dependency. Its
`sql.transaction([...])` submits a **non-interactive** batch — the statements are
built before execution, run sequentially inside one Postgres transaction, and
**no statement can branch on another's result**.

## Decision

- One data-access module (`src/lib/db.ts`) owns the `neon()` client and exposes
  `runBatch(queries, opts)` / `readBatch(queries)` wrapping `sql.transaction`.
- **No ORM, no query builder.** Tagged-template SQL only; `sql.unsafe` is banned.
- Every multi-write operation is one `sql.transaction([...])` batch. There is no
  `BEGIN`/`COMMIT`, no interactive client, no second connection.
- Because a batch cannot read-then-branch, all state-dependent values are computed
  **inside SQL** (prices, totals, tax, `no_struk`, `sisa`) and a batch rejects
  itself by raising: `tp_assert(cond, kode)` raises `P0001` with `app:<KODE>` and
  aborts every prior statement.
- The pure arithmetic module (`lib/sales.computeSaleTotals`) stays the client
  preview and the unit-test seam; a DB seam test asserts stored totals equal it.
- `isolationLevel` is set per batch where reader/writer interleaving matters
  (opname uses `Serializable`); default is `ReadCommitted`.

## Consequences

- One HTTP round trip per page render and per mutation, which is the performance
  design (§6), and no pool to exhaust on Vercel.
- Business rules that need DB state live in SQL, so they are enforced once and
  cannot be bypassed by a second call site. They are harder to unit test, so the DB
  seam tests (§ spec "Testing Decisions") are mandatory, not optional.
- A rejected flow must be expressible as an exception, not an early return. Error
  codes are therefore raised, not returned, by SQL; `lib/db.translate` maps them.
- Reads that must agree with each other use `readBatch` (one snapshot).
- Migrating away from raw SQL later would be a rewrite of every statement; that is
  the deliberate cost of not carrying an ORM for a 12-table schema.

## Alternatives rejected

- **ORM / query builder:** hides SQL but cannot express the guarded
  `UPDATE … WHERE stok >= qty RETURNING`, the `UNION`/window kas balance, or the
  CTE batches without escaping to raw SQL anyway.
- **WebSocket/`Pool` driver with interactive transactions:** keeps the familiar
  read → decide → write flow, but holds a connection on a serverless function and
  adds a pool to tune. The non-interactive shape is a constraint we can meet, and
  meeting it makes every write exactly one statement sequence.
- **Multi-statement scripts with `BEGIN`/`COMMIT`:** unsupported over HTTP, and a
  half-sent script leaves no atomicity guarantee.
