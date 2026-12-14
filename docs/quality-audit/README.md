# Quality audit — toko-pintar-pos

**Checkpoint:** 6 of 9 — pre-implementation plan audit (`/quality-audit spec`), compressed
**Date:** 2026-12-14 — **re-checked 2026-12-14 after the owner's `Amendment 2026-12-14`**
**Scope:** `spec.md`, `design.md`, `architecture.md`, `issues/01`–`13`, `docs/adr/0001`–`0004`,
`docs/agents/*`, `AGENTS.md`, `GLOSSARY.md`, `package.json`, `src/` (Next scaffold only)
**Findings:** [2026-12-14-spec-checkpoint.md](./2026-12-14-spec-checkpoint.md)

## Verdict (after re-check)

**PASS WITH FINDINGS** — implementation may **start** on tickets 02, 04, 05, 07, 09, 10 and 11 once
QA-029 is ruled. Two items still block specific tickets, both documentation decisions, not re-planning:

- **QA-029 (High, blocks 01/03/08/13):** the amendment adds `sales.member_id` alongside the existing
  `sales.pelanggan_id` and says nothing about which one the kasbon path, `/member` and the Transaksi
  filter read. One line in `arch` §2 settles it (rename, or "both, same value").
- **QA-030 (High, blocks 06 in parallel):** ticket 06 reuses `components/receipt/ReceiptActions` from
  ticket 03 but is blocked only by 01, so it cannot build on the frontier.

Everything that was Critical is fixed at the source (`arch` §9 is declared authoritative over every
other document): the drawer posting rule, the `(kasir)`/`(print)` session gate, `SUDAH_DITUTUP`,
`BAYAR_KURANG`, server-side duplicate rejection, the stok-minus ruling, and both shared symbols pinned
to `lib/products.ts`.

## Counts

| Severity | Count | Notes |
| --- | --- | --- |
| Critical | 2 found / **0 open** | both fixed by §9 |
| High | 6 found / **0 open** + **2 new** | all 6 fixed by §9; QA-029 and QA-030 are new and blocking |
| Medium | 13 found / 1 partial + **5 new** | QA-010 partial |
| Low | 7 found / 1 open, 1 partial + **4 new** | QA-024 open, QA-026 partial |
| **Total** | **39** (28 original + 11 new) | |

Re-check result: **25 FIXED, 2 PARTIAL, 1 STILL OPEN** of the original 28; **11 new** (2 High, 5 Medium,
4 Low). None of the new findings is a Critical, and none requires re-planning a feature.

## Checkpoint summary

| Axis | Result |
| --- | --- |
| 1. Correctness of the plan | All 100 user stories have an owning ticket (none orphaned). 8 contradictions recorded: stok-minus override, void-vs-kasbon, `TP-`/`INV-`, `/masuk`/`/login`, `/pelanggan`, print route placement, throttle window, discount clamp. |
| 2. Atomicity + money | `createSale` is one transaction with SQL-authoritative totals and correct race defence on the stock guard. After §9: drawer-only posting (`tunai`→`total`, non-cash→none, kasbon DP→`dibayar`, void→`total` out), no kasbon DP clamp, closed-day postings rejected with `SUDAH_DITUTUP`. Residual: QA-035 (sales/kulakan still post into a closed date) and QA-010 (three kas-balance queries unasserted). |
| 3. Security | Every route group layout (`(app)`, `(kasir)`, `(print)`) calls `requireSession()` (`arch:1274`), all 20 actions guarded, duplicates rejected server-side, cookie gains `maxAge: 43200`. Residual: QA-024 per-IP throttle self-DoS (accepted, unrecorded). |
| 4. Parallel implementation | 01 blocks the graph and now owns both shared symbols (`nilaiStok`, `searchProducts` in `lib/products.ts`). 02–10 remain file-disjoint, but QA-029 (one schema column) must be ruled before 01/03/08/13 and QA-030 adds 03 to 06's blockers. |
| 5. Testability | Ticket 11 now covers net cash posting, duplicate `produk_id`, kasbon DP above total, overpay, negative stock both ways, void-after-close, JS↔SQL totals, member/`waHref`, and records the rollback-isolation deviation with a before/after guard. Gap: QA-010, the three-way kas-balance agreement. |
| 6. Design/UI | Design covers all 18 routes (incl. `/member`), the dense/reduced-whitespace rule, 24 components. New: `users` icon exceeds the stated 24-symbol ceiling (QA-036), and the `Member` nav item has no owning ticket (QA-034). |

## Tests executed

None. There is no application code, no test runner script and no seeded database — nothing to execute.
Every finding is a document-level defect confirmed by reading the cited lines.

## Compressions applied

- Reviewer subagents skipped (single-pass audit, disjoint axes were read by one reviewer).
- `docs/quality-audit/prompts/` not generated; there is no implementation to point a generated prompt at.
- `AUDIT_PLAN.md`, `QUALITY_CHECKLIST.md`, `REMEDIATION_PLAN.md` folded into the findings file (remediation
  per finding) and this README.
- No remediation tickets published: the tracker is local markdown under `.scratch/`, and stage 6 must not
  write tickets.

## Next action

1. **Rule QA-029** in `architecture.md` §2: either rename `sales.pelanggan_id` → `sales.member_id`
   (moving `sales_kasbon_pelanggan_check` and `sales_pelanggan_idx` with it, and S7 at `arch:783`), or
   state that S1 writes both with the same value and that only `member_id` is read by `/member` and the
   Transaksi filter. One paragraph; unblocks 01, 03, 08 and 13.
2. **Add `03` to `issues/06-transaksi.md`'s `Blocked by:`** (QA-030), and list
   `lib/receipt.ts` + `components/receipt/**` in ticket 03's Files-owned line.
3. Patch the §2 DDL block for the three new columns (QA-031) and the action-contract table for
   `memberId`/`strukLebar` (QA-032) so ticket 01's "verbatim from §2" and the amendment stop disagreeing.
4. Add `member` to `listSales` filters (QA-033), the `Member` nav item to ticket 01 (QA-034), and the
   `users` icon to design §10 (QA-036).
5. Then run stage 7: tickets 02, 04, 05, 07, 09, 10, 11 can start in parallel; 03 after 01; 06 after 03;
   08 after the QA-029 ruling; 13 after 01; 12 last.
