# 0003 — Stock ledger is canonical, `products.stok` is a guarded cache

**Status:** accepted
**Date:** 2026-12-14
**Related:** `.scratch/toko-pintar-pos/architecture.md` §2, §4.1

## Context

Every count change must be explainable: "why is it 3 and not 5?" has to be
answerable from data, not from the owner's memory. The alternative — an editable
`stok` column — destroys that, and the product's whole premise (discovery: *stock
is a ledger*) depends on it.

But the register reads up to 800 products on every keystroke and tile render. A
`SUM(qty_delta)` per row per render is not acceptable, and a materialized view or
nightly job adds machinery for a shop with no cron.

## Decision

- **`stock_movements` is canonical.** Append-only, signed `qty_delta`, one row per
  change, with `ref_type`/`ref_id` back to the cause and `stok_setelah` for
  explainability.
- **`products.stok` is a denormalized cache**, written **only** in the same
  transaction that inserts the movement, as `stok = stok + delta`, and only through
  the guarded statement:

  ```sql
  update products set stok = stok - $qty
   where id = $id and stok >= $qty
  returning stok
  ```

  The `WHERE stok >= qty` predicate (not a prior `SELECT`) is the race defence:
  concurrent cashiers serialize on the row lock, and under `ReadCommitted` the
  predicate is re-evaluated against the newly committed row, so a sale either sees
  enough stock or matches zero rows.
- **No UI exposes a stock field.** The repair path is one `koreksi` movement
  (opname), never a direct `UPDATE products.stok`.
- **Reconciliation is a view, not a job:** `v_stok_rekonsiliasi` exposes
  `stok_cache`, `stok_ledger` and `selisih`; the Laporan stock screen surfaces any
  nonzero difference.
- **Effects are keyed so a replay cannot repeat them:** a sale's idempotency key,
  and a partial unique index `stock_movements (ref_id, produk_id) where
  ref_type = 'void'`, make double-posting a unique violation rather than a
  conditional status check.

## Consequences

- Reads stay single-table selects; the register's grid is one `SELECT`.
- Every writer must remember to write both rows — enforced by the single guarded
  statement living in `lib/stock`/`lib/sales` and by the reconciliation view
  catching any future code path that forgets.
- The cache can legitimately go negative (opname may not, sales may not) or drift
  after a manual database edit; the view makes that visible next render instead of
  silently wrong.
- `stok_setelah` is written from the update's `RETURNING`, so it is the true
  post-lock value rather than a recomputed guess.
- Opname (absolute count) needs `Serializable` because it mixes an absolute write
  with concurrent deltas; that cost is confined to one batch.

## Alternatives rejected

- **Editable `stok` column:** cheapest to build, destroys explainability and the
  "disappearing item" diagnosis the product exists to fix.
- **Aggregate on read, no cache:** correct and cache-free, but 800 correlated
  `SUM`s per render.
- **Trigger-maintained cache:** moves the write into the database (tempting), but
  the guard `stok >= qty` must be able to *reject* the movement — an `AFTER INSERT`
  trigger cannot abort a business decision as cleanly as the statement that carries
  it, and it hides the rule from the test seam.
- **Redis/advisory-lock serialization:** extra infrastructure for a counter that
  already serializes on the product row.
