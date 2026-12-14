# 12 — Polish (a11y, keyboard, states, responsive, print)

**Status:** done
**Blocked by:** 02, 03, 04, 05, 06, 07, 08, 09, 10
**Files owned:** `src/app/globals.css`, `src/components/ui/**`, and — because every page ticket is a blocker and therefore `done` before this one starts — the page files owned by 02–10 (`src/app/(app)/**`, `src/app/(kasir)/**`, `src/app/(print)/**`, `src/app/(auth)/**`). No ticket is open concurrently with this one, so there is no concurrent overlap; 01's files are also finished and may be corrected here.

## Goal

Every screen meets design §9 and the interaction contract end to end: keyboard-complete, screen-reader sane, honest empty/error/loading states, usable at 1024–1440, and correct in print. Replaces the informal stage-8 review with a fix pass over stories 97–100, 8, 34–40, 98, and the a11y table in design §9.

## Scope (in)

- **Keyboard:** register shortcut table verified literally (design §8.1): `/`, `F2`, `F4`, `F8`, `Esc` (three behaviours), `Enter` in search/tiles/sheet, arrows, `+`/`-`/`Delete` on a cart line, `?` cheatsheet. Nothing bound to a bare letter except `/`. Every shortcut has a visible control. Back office: skip link, `Tab` order per design §8.2, focus to `h1` on route change, modal focus trap + restore.
- **a11y:** per-row audit of design §9 — one `main`, one `h1`, descending headings, `lang="id"`, per-route `title`, table `caption`/`th scope`, `aria-sort` only where sorting exists, labels tied via `aria-describedby`, `role="alert"` for errors and `aria-live="polite"` for the two permitted regions per screen, `role="switch"` + `aria-checked` on PPN and stok-minus, `⚠` with `aria-label`, money contrast ≥ 7:1 (`ink`, `sage`/`danger-ink`/`success-ink` only), direction spelt not colour-coded, 200 % zoom on read-only pages, 44px touch targets on `/kasir`.
- **States:** every list has an empty state; every mutation failure shows Indonesian copy and keeps prior state with a retry; each route ships a `loading.tsx` matching its geometry (fill any gaps 02–10 left); refetches keep old data with the 2px progress bar; skeletons static under reduced motion.
- **Responsive:** verify 1024, 1280, 1440 (and 1920 max-width centering); `/kasir` shows the below-1024 notice; no horizontal scroll on any back-office list; toolbar wraps at ≤1100; row actions visible at ≤1279 (no hover-only affordance on touch).
- **Print:** `@page` 80mm + 58mm degradation, `@media print` hides shell/chrome/buttons, page background white, black text, `STRUK VOID` textual line with the watermark `aria-hidden`; verify the `(print)` group does not inherit the shell.
- **Motion:** 120ms hover, 180ms modal, 0 for money figures; one reduced-motion rule zeroes both; no page transitions, no number count-ups.

## Scope (out)

- No new features, no new routes, no schema or action changes. If a fix requires a data change, open a new ticket instead of smuggling it in.
- No design token changes beyond fixing a genuine contrast or spacing defect (and then say so in the PR body).
- No new dependency of any kind — no `axe-core`, no `eslint-plugin-jsx-a11y` unless it is already installed (it is not; use manual checks and the browser's accessibility tree).

## Implementation notes

- Work route by route with the §9 table open; each route is one commit with a before/after note in the PR description.
- The two live regions per screen rule is a ceiling: adding a third `aria-live` is a defect, not an improvement.
- `:focus-visible` ring lives once in `globals.css`; never remove the outline, never replace with `box-shadow` (it clips inside `overflow` panels).
- The register's fixed skeleton is architectural: fixing a reflow by letting the grid scroll horizontally is a regression, not a fix.
- `Money` with `ink-muted`/`ink-subtle` is the most likely contrast defect — fix by tone, never by changing the token.
- Print: verify with the browser's print preview at 80mm and 58mm, and with JavaScript disabled for the screen version (no layout depends on JS).
- Check reduced motion with the OS setting, not by toggling a class.

## Acceptance criteria

1. A full keyboard-only pass works for: login → register sale with discount, tender, print → new sale; and dashboard → produk create → stok kulakan → opname → kas manual + close → kasbon pay → laporan range change → pengaturan save. No mouse, no focus trap escape, no invisible focus.
2. Every route has exactly one `main`, one `h1`, a route-specific `title`, and headings that descend; the skip link is the first focusable element in the shell and lands on `#main`.
3. Every table has a visually hidden `caption` and `th scope`; every money cell is right-aligned with tabular numerals; no money amount uses `ink-muted`/`ink-subtle`.
4. Every form control has a visible label and every error is text, tied by `aria-describedby`, `aria-invalid`, and receives focus on submit.
5. Exactly two live regions per screen, `polite` except errors; cart total and toasts only; errors are `role="alert"`.
6. All destructive dialogs (void, hapuskan, close, archive, clear-cart ≥5, PIN change) trap focus, restore it to the trigger, and suppress `Esc` while a mutation is in flight.
7. Every route has a `loading.tsx` whose skeleton matches the final geometry; no cumulative layout shift on the dashboard, the two lists, and the register grid.
8. Every list has an empty state with Indonesian copy and, where relevant, a CTA; a forced DB error shows a retry affordance without a stack trace.
9. 1024×768, 1280×800, 1440×900: no horizontal scroll on any back-office route; `/kasir` keeps its 340px cart and fixed pay bar; below 1024 the register shows `Perbesar jendela ke minimal 1024px`.
10. 200 % zoom at 1280 keeps read-only pages usable without horizontal scroll.
11. Print preview of `/struk/[id]` at 80mm and 58mm shows no shell chrome, ≥7:1 black-on-white, the full line set, the footer, and the `STRUK VOID` line for a voided sale.
12. Reduced motion zeroes transitions and stops skeleton pulsing; money figures never animate.
13. `npm run build`, `npm run lint`, and `npm run test` pass; no new dependency appears in `package.json`.

## Tests

- `npm run build`, `npm run lint`, `npm run test`.
- Manual keyboard-only script (criterion 1) on a seeded dev branch, recorded as a checklist in the PR body.
- Browser accessibility tree inspection per route; manual contrast spot-check of every money tone.
- Print preview at 80mm and 58mm; OS reduced-motion pass; 200 % zoom pass.
- Ticket 11's suites must still pass untouched — if a fix breaks one, the fix is wrong.

## Notes for the implementer

- Next.js 16: `loading.tsx` must be a Server Component; do not add `'use client'` to it. Route `title` comes from `metadata` in the nearest layout or page — do not set `<title>` in JSX.
- `prefers-reduced-motion` handling is one global rule in `globals.css`; per-component media queries are duplicates.
- Tailwind v4: `group-hover`/`focus-visible:` variants are fine; arbitrary `[&…]` selectors are not — if a state needs one, the primitive is missing a prop, so add the prop in `src/components/ui/**` instead.
- Print CSS must not use `transform` for the watermark in a way that clips at 58mm; scale it or reduce it.
- Do not "fix" the 12px mono `no_struk` or the 13px base — those are the design.
- This ticket may edit finished page files; it may not edit an open one. Check `Status:` lines before starting: every blocker must read `done`.

---
## Amendment 2026-12-14 (authoritative — see architecture.md §9)

- **Blocked by:** 02, 03, 04, 05, 06, 07, 08, 09, 10, **11**, 13.
- Responsive check now covers the member picker and receipt action grid at 1024px.
- Copy check: no `INV-` anywhere; every sale number is `TP-`.
- Verify `/kasir` and every back-office route redirect to `/masuk` when unauthenticated.
- Verify the Bluetooth sheet's disabled/unsupported states and that `Kirim WA` is disabled without a member phone.

---
## Polish log

### Files changed

- `src/components/ui/modal.tsx` — pop 120ms → 180ms (ticket + §8.6); added `size={320}` for the shortcut sheet.
- `src/components/ui/tabs.tsx` — `aria-controls` now opt-in (`panels`), only rendered when a `#panel-<value>` exists (it did not; the IDREF was dangling on `/kasir`, `/kasbon`, `/pengaturan`, register chips); chip height 44px on coarse pointers.
- `src/components/ui/qty-stepper.tsx` — dropped the per-line `aria-live` (one live region per cart line is a hard defect); icons 44px on coarse pointers.
- `src/components/ui/money.tsx` — `muted`/`strike` tones resolved to `text-ink` (void keeps line-through); no amount below 7:1.
- `src/components/ui/keypad.tsx` — `role="group"` so the `aria-label` is honoured.
- `src/components/ui/search-input.tsx` — unchanged (checked: labelled, clearable, shortcut hint).
- `src/components/receipt/receipt-actions.tsx` — Bluetooth button `disabled` + `title="Browser tidak mendukung Bluetooth"` when `navigator.bluetooth` is absent (`useSyncExternalStore`, SSR-safe); `Kirim WA` already disabled without a member phone, unchanged.
- `src/app/(app)/layout.tsx` + new `src/app/(app)/_components/shell/focus-main.tsx` — focus the page `h1` and reset `#main` scroll on client-side route change, skipped on first mount (§8.2).
- `src/app/(app)/pengaturan/_components/settings-view.tsx` — `panels` prop (real `#panel-*` element exists there).
- `src/app/(kasir)/kasir/_components/modals.tsx` — shortcut sheet 400 → 320px (§8.1).
- `src/app/(kasir)/kasir/_components/member-picker.tsx` — popover 300 → 320px, focus returns to the trigger on `Esc`/select, `ArrowUp`/`ArrowDown` move between rows and back into the search field (§13.2).
- `src/app/(kasir)/kasir/_components/payment-sheet.tsx` — change amount no longer `ink-muted`; the wrapper span (and its `cn` import) removed.
- `src/app/(app)/stok/kulakan/kulakan-form.tsx` — removed the per-row `role="alert"` (a table of N rows produced 2N live regions; the summary alert remains); suggestion-row modal price now `text-ink`.
- `src/app/(app)/kasbon/_components/payment-form.tsx` — "Sisa setelah" is a static preview, not a live region (saved / error remain the two).
- `src/app/(app)/kasbon/_components/create-kasbon-modal.tsx`, `src/app/(app)/kas/_components/kas-entry-modal.tsx`, `src/app/(app)/member/_components/member-form-modal.tsx`, `src/app/setup/setup-form.tsx` — focus the first invalid field on submit (AC 4).
- `src/app/(app)/transaksi/[id]/page.tsx` — `title` `Detail transaksi`; HPP column `text-ink`.
- `src/app/(app)/produk/[id]/page.tsx` — `title` `Detail produk`.
- `src/app/(app)/kasbon/[id]/page.tsx` — `title` `Detail kasbon`; `dari Rp …` supporting amount no longer `ink-muted`.
- `src/app/(kasir)/kasir/page.tsx` — `title` `Kasir`.
- `src/app/(print)/struk/[id]/page.tsx` — `title` `Struk`; 58mm paper gets its own `@page` (a data attribute cannot change `@page`), plus `print:bg-white`.

### Per route (changed / needs eyes-on)

- `/` — verified: one `main`, `h1` + `h2` sections, `dl` stat grid, one `aria-live` (toasts). Void amount now `ink` + line-through. Needs eyes-on: page has 4 `StatCard`s, design's `Kas di toko` card was ticket-02 scope and is still absent (recorded, not added).
- `/kasir` — title, shortcut sheet 320px, steady 180ms pop, no per-line live regions (cart total only), picker width/keys/focus. Needs eyes-on: keyboard script, 44px targets on a coarse pointer, below-1024 notice.
- `/transaksi` — verified: `caption`, `th scope`, right-aligned tabular money, result-count region, one `role="alert"`. Needs eyes-on: voided row colour (deliberate deviation, below).
- `/transaksi/[id]` — title + HPP cell. Needs eyes-on: 200% zoom (widest back-office table).
- `/produk` — verified: `caption`, scope, right-aligned money, `⚠ aria-label`, row-count region, empty + filter-empty states. No change.
- `/produk/[id]` — title only.
- `/stok` — verified: two tables with `caption`/scope, direction column textual, money right-aligned. No change.
- `/stok/kulakan` — live regions reduced to running total + confirm; price cell tone. Needs eyes-on: per-row error text is visible but no longer announced individually (the summary alert announces the blocked reason).
- `/stok/opname` — verified: caption, per-row `aria-label`, `selisih` stated in words, summary region. No change.
- `/kas` — verified: ledger caption/scope, direction column, saldo region ≥7:1. Entry modal now focuses the first invalid field.
- `/kasbon` — verified: both tables captioned, amounts right-aligned, outstanding total region. Tabs no longer carry a dangling `aria-controls`.
- `/kasbon/[id]` — title, `dari` amount contrast, payment preview silent. Needs eyes-on: pay-with-keyboard flow.
- `/laporan` — verified: `caption`/scope in both tables, right-aligned money, `role="alert"` sections with a reload retry. No change.
- `/member` — verified: `caption`/scope, right-aligned money, row-menu `aria-haspopup`, empty + error states. Member form focuses the first rejected field.
- `/pengaturan` — verified: `role="switch"` + `aria-checked`, `radiogroup` for paper width, `tabpanel`. Tabs keep `aria-controls` here because `#panel-*` exists.
- `/masuk` — verified: one `main`, `h1`, labelled PIN field, keypad `role="group"`, throttle countdown in text. No change.
- `/setup` — verified: one `main`/`h1`, labelled fields, first-invalid focus. No change beyond the focus fix.
- `/struk/[id]` — title, 58mm `@page`, white print background, `STRUK VOID` text + `aria-hidden` watermark, chrome hidden. Needs eyes-on: print preview at 80mm and 58mm, and the `(print)` group with JS disabled.

### Deviations and contradictions (chosen, not silently)

1. **Motion timing** — design §7 says 120ms for modal; §8.6 and this ticket say 180ms. Used 180ms (the more specific, later rule).
2. **Voided amount tone** — design §9's `/transaksi` row allows `ink-muted` for the voided amount, but §9 rule 4 and AC 3 forbid `ink-muted` on any money. Used `text-ink` + line-through, which keeps the void signal and satisfies AC 3.
3. **`/kasbon` tabs** — design §9 lists `aria-controls` on the tabs, but that page renders no `#panel-*` element, so the attribute was an invalid IDREF. Made it opt-in and enabled it only on `/pengaturan`, which does render a panel.
4. **Dashboard stat card count** — design asks for a `Kas di toko` card; the dashboard has 4. That is ticket 02's scope, so it was recorded rather than added here.

### Human / browser checks (not runnable from this agent)

1. Keyboard-only script (AC 1): login → sale with discount, tender, print → new sale; dashboard → produk create → kulakan → opname → kas manual + close → kasbon pay → laporan range → pengaturan save.
2. Browser accessibility tree per route; contrast spot-check of every money tone (the `Money` change should make void rows visually identical to before minus the muted tone).
3. Print preview of `/struk/[id]` at 80mm and 58mm; `(print)` group with JavaScript disabled.
4. OS reduced motion: skeletons static, no number transitions.
5. 1024×768, 1280×800, 1440×900, 1920 centering; 200% zoom at 1280; no horizontal scroll on any back-office list.
6. Real browser without Web Bluetooth (Bluetooth button disabled with the tooltip) and a member without a phone (`Kirim WA` disabled + hint).

### Verification

```
npm run build                                                 exit 0
npm run lint                                                  exit 0
npm run test                                                  exit 0  (19 pass, 34 skip: no DATABASE_URL)
node --env-file=.env.local --test "tests/**/*.test.ts"         exit 0  (52 pass, 1 skip: no BASE_URL/TEST_PIN)
npm run db:verify                                             exit 0  (11 pemeriksaan lulus)
```

Unauthenticated, against `npm run start` (`curl -s -o /dev/null -w "%{http_code}"`): `/`, `/kas`, `/kasbon`, `/kasbon/1`, `/kasir`, `/laporan`, `/member`, `/pengaturan`, `/produk`, `/produk/1`, `/stok`, `/stok/kulakan`, `/stok/opname`, `/struk/1`, `/transaksi`, `/transaksi/1` all return `307` to `/masuk` (with `?next=`); `/masuk` and `/setup` return `200`.

Checked and unchanged: no `INV-` anywhere (all sale numbers are `TP-`); `loading.tsx` present for every route; `:focus-visible` ring exists once in `globals.css` with no `box-shadow`; one `prefers-reduced-motion` rule; every `<th>` carries `scope` and every `<table>` a `caption`.
