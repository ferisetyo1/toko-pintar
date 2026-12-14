# Stage 8 remediation — 2026-12-14

Every finding from `stage8-review-2026-12-14.md` is closed. Two documented
deviations and one rejected finding are listed at the end.

| ID | Sev | Fix |
| --- | --- | --- |
| A1 | High | `src/lib/dashboard.ts`: laba is now `Σ total − Σ qty × harga_modal`, the same definition `src/lib/reports.ts` uses and the one spec "HPP" fixes. Dashboard and `/laporan` agree on a PPN-enabled day (verified: 187.650 today from both). |
| A2 | Medium | `settings-view.tsx`: panel is a `<fieldset role="tabpanel">` with an `sr-only` `<legend>`; duplicated `aria-label` kept for the tabpanel role. |
| A3 | Medium | `settings-view.tsx`: save button is focusable with `aria-disabled={!dirty || saving}`, the submit handler takes the dirty flag and returns early, and the bar copy announces `Belum ada perubahan` / `Ada perubahan belum disimpan` in a polite live region. |
| A4 | Low | Filter chips use `aria-current="true"`; only real navigation (`nav-item.tsx`, `top-bar.tsx`) keeps `"page"`. Radio-group/arrow-key promotion is **not** done — see deviation 1. |
| B1 | Medium | `tabs.tsx`: with `panels` it stays `tablist`/`tab`; without one it is now `radiogroup`/`radio` with `aria-checked` and roving `tabIndex`. Payment method, category chips and discount type therefore stop claiming a panel they do not have. |
| B2 | Medium | `globals.css`: `--color-ink-subtle` is `#6f6f68` (5.07:1) as design §2 requires. |
| B3 | Medium | `cart-panel.tsx`: the `li` is no longer a tab stop; `+`/`-`/`Delete` are handled on the `<ul>` and resolve the line from `data-produk`/`data-qty`. Verified: `+` on a focused `Tambah` button still increments. |
| B4 | Low | `field.tsx`: the hint and the error both render, and `aria-describedby` lists both ids. |
| B5 | Low | `struk/[id]/page.tsx`: the `qty × harga` line is `text-ink`, not `ink-muted`. |
| C1 | Medium | `actions/stock.ts`: opname reason is validated server-side with `min: 8`, matching the form and the other reason fields. |
| C2 | Low | `lib/stock.ts`: kulakan passes `businessDate()` instead of an inline `at time zone 'Asia/Jakarta'` cast. |
| C3 | Low | `lib/stock.ts` / `actions/stock.ts` / `tests/db/opname.test.ts`: the unused `actor` parameter is gone. |

## Deviations kept

1. **A4 (radio group).** The chips are `<Link>`s that change a URL, so they stay
   links with `aria-current="true"`. Promoting them to `role="radio"` would make a
   navigation lie about being a form control (the mirror of B1). Arrow-key roving
   across `<Link>`s would also need `preventDefault` on every arrow press, which
   breaks the scroll behaviour those pages rely on at 640px.
2. **`normalizePhone` accepts landlines** (`021-…` → `6221…`). It is documented as
   mobile-only in `tests/README.md`; tightening it is a product decision, not a
   defect, because the owner may legitimately only know a shop landline.

## Not verifiable here

Physical Bluetooth printer output (58/80mm), a real screen reader, the OS
reduced-motion switch. The global rule, the print stylesheet and the disabled
states were read and rendered, not heard or printed.
