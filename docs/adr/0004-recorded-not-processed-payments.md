# 0004 — Payments are recorded, not processed

**Status:** accepted
**Date:** 2026-12-14
**Related:** `.scratch/toko-pintar-pos/architecture.md` §3, §5

## Context

The target shop already accepts cash, shows a static QRIS sticker, a bank transfer
and a card terminal. The app must record *which* method was used and *how much
money actually moved*, so that laba, the kas book and the drawercount are true.
Real acquiring needs merchant onboarding, a payment provider SDK, webhooks, refunds
and reconciliation against a settlement report — a business relationship, not a
feature.

## Decision

- `sales.metode` ∈ `tunai | qris | transfer | debit | kasbon`. Nothing in the
  system talks to a payment provider. No webhook endpoint, no provider SDK, no
  card data.
- `sales.dibayar` records what entered the drawer (or the account) at sale time:
  `tunai` = the tender (≥ total, change = `dibayar - total`), other non-cash
  methods = `total` (the server derives it, the client's value is ignored), `kasbon`
  = the down payment (0 … total).
- **One kas `masuk` per sale, and only when `dibayar > 0`.** A Kasbon sale with no
  down payment writes no kas row — recording cash that was never received would
  corrupt the drawer count. This is a deliberate refinement of "every sale writes a
  kas `masuk`".
- A void posts one kas `keluar` for the original `dibayar` (none when it was 0) and
  restores stock; the original rows are never mutated.
- QRIS/transfer/debit are labelled `recorded, not verified`: the app trusts the
  operator's confirmation, exactly as the notebook did.

## Consequences

- Settlement differences (the QRIS provider's fee, a pending transfer) surface as
  a kas `selisih` at daily close, not as an app error. That is the correct place
  for them.
- Adding a gateway later means a new `payment_intents` concept and a webhook route;
  `sales.dibayar` becomes "settled amount" and the current behaviour stays valid as
  the manual path.
- Laporan's method split answers "how much cash actually moved" because `tunai`
  and `kasbon` are distinguishable from claims of non-cash payment.
- No PCI scope, no provider credentials, no outbound payment calls — the app stays
  offline-tolerant on the write path (it only needs Neon).

## Alternatives rejected

- **QRIS/payment gateway integration:** merchant onboarding is a human action, and
  the spec lists it explicitly out of scope.
- **Card terminal integration:** vendor-specific SDK and hardware on a Vercel
  function; no.
- **Treating kasbon as a kas entry:** would inflate the drawer by money that was
  never received and break daily close.
