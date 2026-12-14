# Discovery: toko-pintar-pos

**Status:** brainstormed 2026-12-14

## Problem

Warung and small-shop owners in Indonesia run on notebooks: sales, kulakan,
kasbon, and daily cash are written by hand and reconciled at night, if at all.
The consequences are concrete — stock counts drift until an item "disappears",
profit is guessed rather than known, and a customer's kasbon is remembered
instead of tracked. Buku Warung solved the bookkeeping half of this on mobile,
but its cashier mode is thin (no barcode, no real stock movement ledger) and its
UI is phone-first forms, not a counter-speed register.

## Users

| Actor | Context | Current workaround |
| ----- | ------- | ------------------ |
| **Pemilik warung** (owner) | Owns one shop, ~100–800 SKUs, 1–2 staff. Checks numbers on a phone or laptop at closing. | Notebook + calculator; recaps daily takings by hand; trusts memory for kasbon. |
| **Kasir** (staff) | Stands at the counter, serves a queue. Often a cheap laptop or tablet, sometimes a barcode scanner. | Calls prices from memory or a price list taped to the counter; writes the total on a notepad. |

Trigger: a shop outgrows the notebook (more SKUs, a second staff member, or a
kasbon the owner forgot). Failure if unmet: lost profit visibility, stockouts on
best sellers, uncollected kasbon.

## Solution direction

A single-tenant web POS + bookkeeping app, "Toko Pintar", that pairs a
keyboard/touch-fast **register** with a dense **back office** sharing one design
system:

- **Kasir** — search-first product grid with category tabs and barcode/SKU
  entry, live cart pinned to the right, sticky pay bar. Payment methods tunai,
  QRIS, transfer, debit; cash quick-tender buttons and kembalian. Sale posts
  stock `keluar` movements, freezes HPP on each line, writes a kas `masuk`
  entry, and renders a printable receipt.
- **Produk & stok** — product CRUD, append-only stock movements, low-stock
  badges, opname (koreksi) adjustment, kulakan (stock in + kas out in one form).
- **Transaksi** — filterable sale list (date, method, cashier, search by
  `no_struk`), receipt reprint, void that reverses stock and kas.
- **Kas** — cash book with running balance, manual masuk/keluar with categories,
  daily close summary.
- **Kasbon** — named customer debts from a sale or manual entry, partial
  payments, outstanding per customer.
- **Laporan** — omzet/HPP/laba per day-week-month, top produk, method split,
  kas balance, stock value.
- **Dashboard** — today's omzet, transactions, laba, low stock, kas balance,
  7-day sparkline, recent sales.

Product decisions taken (owner absent, defaults chosen and recorded):

1. **One shop per deployment.** Multi-outlet is out of scope; it doubles the
   schema and the UI for a feature the target user does not need yet.
2. **Payments are recorded, not processed.** No gateway, no QRIS merchant
   integration. The register must work today for a warung that already accepts
   cash and shows a static QRIS sticker. Real gateway is a later feature.
3. **Login is a shop PIN**, not email/password or OAuth. Staff turnover is high;
   a 4–6 digit PIN on a shared counter device is the realistic model.
4. **Stock is a ledger.** No editable `stok` field on produk; every change is a
   movement, so the count is always explainable.

## Alternatives considered

| Option | Why rejected |
| ------ | ------------ |
| Use Buku Warung / Majoo as-is | No API, no custom stock ledger, no offline-first build; the point is a fast, owned register. |
| Generic e-commerce (Shopify) | Optimised for online orders and shipping, not counter speed and kas bookkeeping. |
| Offline-first PWA with local SQLite + sync | Correct long-term for warungs with bad connectivity, but sync/conflict machinery dwarfs the feature set. Server-first with a fast client cache now; offline is a later ADR. |
| Mobile-only layout (Buku Warung style) | The reference is phone-first, but the stated requirement is a modern, whitespace-lean desktop UI that also works on a tablet. |
| Include payments via Stripe/QRIS gateway | External merchant onboarding is a human action; out of scope for this build. |

## Success measures

- Cashier can complete a 3-item cash sale in ≤ 6 interactions after search.
- Every sale leaves exactly one stock `keluar` movement per line and one kas
  `masuk` entry; voiding reverses both.
- Dashboard numbers reconcile with the kas book and transaction list for the
  same day.
- Lighthouse desktop performance ≥ 90 on the kasir route, no layout shift when
  the cart grows.

## Open questions

- Receipt printing: browser `window.print()` + 58/80mm CSS, or a PDF? Default:
  print CSS, 80mm.
- Tax (PPN) is per-shop configurable and off by default — settle field naming in
  the spec.
- Does a void need an audit trail (reason + actor)? Default: yes, reason
  required, actor from session.
- Offline behaviour: defer, record an ADR only if implementation exposes a real
  gap.

## Domain notes

New terms flagged for `GLOSSARY.md` (written): pergerakan stok, kulakan, kasbon,
opname, HPP, no_struk, kembalian.
