# Stage 8 review — toko-pintar — 2026-12-14

Read-only review of the implemented app against `.scratch/toko-pintar-pos/spec.md`,
`.scratch/toko-pintar-pos/design.md`, `.scratch/toko-pintar-pos/architecture.md`
and the repo conventions in `AGENTS.md` / `docs/agents/domain.md`.

Scope: working tree as it stands (the directory is not a git repository, so there
is no commit baseline to diff). Accepted deviations already recorded in
`.scratch/toko-pintar-pos/issues/12-polish.md` and
`docs/quality-audit/2026-12-14-spec-checkpoint.md` are not re-filed.

Checks actually executed: `npx tsc --noEmit` (clean, exit 0), full route inventory
against design §3.3, per-route `loading.tsx` / empty state / error-retry audit,
four-axis grep of every interactive component, and a manual read of all files under
`src/lib/` and `src/app/actions/`.

---

## Axis A — spec and design conformance

| ID | Severity | File:line | Finding | Evidence | Suggested fix |
| --- | --- | --- | --- | --- | --- |
| A1 | High | `src/lib/dashboard.ts:115-121` | Dashboard "Laba hari ini" excludes PPN, the reports section does not. The two screens print different profit for the same business day whenever PPN is on, and the dashboard number contradicts the spec's formula. | Dashboard computes `sum(subtotal - diskon) - Σ qty × harga_modal`, with the comment "PPN is not profit". `src/lib/reports.ts:164` computes `sum(j.omzet) - sum(j.hpp)` where `omzet = sum(sales.total)` (PPN included). `spec.md:341` fixes the definition: "Laba = `Σ total − Σ HPP` over non-void sales". `src/app/(app)/page.tsx:105` prints it as "Laba hari ini" plus a margin derived from the PPN-inclusive `omzet` (`page.tsx:69-71`). | Use one definition in one place: compute dashboard laba as `sum(total) - Σ qty × harga_modal` (or extract the reports expression into a shared SQL fragment) so both screens agree with spec 341. |
| A2 | Medium | `src/app/(app)/pengaturan/_components/settings-view.tsx:170-174` | The settings panels are a bare `div role="tabpanel"`; design §9 requires each panel to be a `fieldset` with a `legend`, so the panel's form controls have no group name for assistive tech. | `design.md:1160`: "tabs, each panel a `fieldset` with `legend`". Implementation has `<div id={panel-<tab>} role="tabpanel" aria-label={…}>` wrapping `Card` components; `rg 'fieldset\|legend' settings-view.tsx` returns no match. | Wrap each panel body in `<fieldset>` with an `sr-only` `<legend>` equal to the tab label, and drop the duplicated `aria-label`. |
| A3 | Medium | `src/app/(app)/pengaturan/_components/settings-view.tsx:466` | Save uses native `disabled={!dirty}`, not the `aria-disabled` + visible dirty copy the design specifies. A native disabled button leaves the tab order, so the control is not "reachable" and the dirty state is never announced. | `design.md:1160`: "Save is reachable and announces dirty state via `aria-disabled` + visible copy". Code: `<Button type="submit" variant="primary" disabled={!dirty} loading={saving}>Simpan perubahan</Button>`; the only adjacent copy is the static `Setiap perubahan berlaku pada transaksi berikutnya` (`:465`). | Keep the button focusable: `aria-disabled={!dirty \|\| saving}` plus a guard in `onSubmit`, and render "Belum ada perubahan" / "Ada perubahan belum disimpan" next to it. |
| A4 | Low | `src/app/(app)/transaksi/page.tsx:81-99`, `src/app/(app)/laporan/_components/range-picker.tsx:30-53` | Range and filter chips are `<Link>`s inside `role="group"` with `aria-current="page"`. The design calls for a radio group with arrow-key navigation. Arrow keys do nothing, each chip is its own tab stop, and `aria-current="page"` is applied to a same-page filter that is not a page. | `design.md:1148`: "Range chips are `role="tablist"`-like radio group → arrow keys"; `design.md:1159`: "Range chips are a radio group with arrow keys". Code uses `<Link href=… aria-current={active ? "page" : undefined}>` in both files. Same `aria-current="page"` misuse in `member-toolbar.tsx:56`, `produk-toolbar.tsx:118,137`, `laporan/page.tsx:238`. | Use `aria-current="true"` at minimum; to meet the design, promote the chip row to `role="radiogroup"` with `role="radio"` + `tabIndex` roving and Left/Right/Home/End handlers, navigating on change. |

Route inventory (design §3.3 vs code) matched: 18 pages exist — `(app)` 14 including `/member`, `(kasir)/kasir`, `(print)/struk/[id]`, `(auth)/masuk`, `/setup`. `loading.tsx` exists for every route except `/masuk`, `/setup`, `/struk/[id]`, which is what the design specifies. Every design-listed empty state and per-route error retry is present (`(app)/error.tsx`, `(app)/transaksi/error.tsx`, `report-sections.tsx` `SectionError`, `member/_components/retry-button.tsx`, dashboard link retry).

---

## Axis B — accessibility and interaction (WCAG 2.x core)

| ID | Severity | File:line | Finding | Evidence | Suggested fix |
| --- | --- | --- | --- | --- | --- |
| B1 | Medium | `src/components/ui/tabs.tsx:50-71` | `Tabs` always renders `role="tablist"` and `role="tab"`, and sets `tabIndex={selected ? 0 : -1}`. It is reused for controls that choose a value and have no tabpanel: payment method, category filter, discount type, opname category. Screen readers announce "tab, selected" with no panel to follow, and the non-selected options are removed from the tab order even though they are plain choices. | `tabs.tsx:51` `role="tablist"`, `:67` `role="tab"`, `:70` `aria-controls` only when `panels` is set. Call sites without `panels`: `payment-sheet.tsx:88` (metode), `register.tsx:205` and `opname-form.tsx:164` (`CategoryChips`), `modals.tsx:66` (diskon tipe). `/pengaturan` (`settings-view.tsx:161`, `panels`) is the only real tablist. | Add a `role="radiogroup"` mode (`role="radio"` + `aria-checked`, roving `tabIndex`, arrow keys) and use it for the method/category/discount controls; keep `tablist` only where a `#panel-*` exists. |
| B2 | Medium | `src/app/globals.css:15` | The subtle text token was never darkened. Design amendment requires `#6F6F68` (5.07:1); the shipped value is `#909088` (3.22:1), so every node using `text-ink-subtle` for readable text fails WCAG 1.4.3 at 11–12px. | `design.md:1260`: "`--color-subtle` `#909088` is 3.22:1 on white. Darkened to `#6F6F68` (5.07:1). §2 still says `#909088`; treat `#6F6F68` as the shipped subtle step." `globals.css:15`: `--color-ink-subtle: #909088`. Real text using it: `sidebar.tsx:94` ("Toko" section label), `user-menu.tsx:64` (user name), `payment-modal.tsx:173` and `payment-form.tsx:118` ("Masuk ke kas otomatis."), `report-sections.tsx:255` (hint), `error.tsx:24` (digest). | Change the token to `#6F6F68` in `globals.css` and re-check the money rule (design rule 4 still forbids muted/subtle on amounts). |
| B3 | Medium | `src/app/(kasir)/kasir/_components/cart-panel.tsx:78-95` | Each cart line is a focusable `<li tabIndex={0}>` carrying its own `+`, `-`, `Delete`/`Backspace` handlers. That adds one tab stop per line before the `−`/qty/`+` controls, and puts a keydown handler on a non-interactive role. The design's stated tab path is `−`, qty value, `+`. | `design.md:1090`: "cart lines (each line: `−`, qty value, `+`)". Code: `tabIndex={0}` and `onKeyDown` on the `li`, with the guard `if (target.tagName === 'INPUT' \|\| 'BUTTON') return`. Nothing in design §8.1 puts the line container in the tab order. | Drop `tabIndex`/`onKeyDown` from the `li` and put the `+`/`-`/delete handlers on the stepper buttons (or a single roving `role="group"` per line) so the tab path matches §8.1. |
| B4 | Low | `src/components/ui/field.tsx:54-62` | The hint is unmounted, not just unlinked, as soon as a field error exists (`error ? … : hint ? …`). Hints that carry data rather than rules disappear exactly while the user is fixing the error. | `payment-modal.tsx:138-139` passes `hint={Sisa kasbon ${formatRupiah(sisa)}}`; on a validation error the hint element is replaced, so the remaining balance is no longer on screen or in `aria-describedby`. | Render both: keep the hint paragraph and add `aria-describedby="${hintId} ${errorId}"` when both exist. |
| B5 | Low | `src/app/(print)/struk/[id]/page.tsx:102` | The printed unit price (`qty × harga`) uses `text-ink-muted`, which is 5.4:1 — below the ≥7:1 the design states for `/struk`, and rule 4 forbids `ink-muted` on any money amount. | `design.md:1150`: "Print: black on white, ≥7:1". `design.md:1167`: "`ink-muted` and `ink-subtle` are never applied to a money amount". Code: `<span className="block text-ink-muted">{`${l.qty} × ${uang(l.hargaJual)}`}</span>`. | Use `text-ink` for that span (the line name can stay muted or go `ink` too). |

Verified as conformant and therefore not filed: one `main`/one `h1` per route; heading order on `/kasbon/[id]` and `/produk/[id]`; `caption` + `th scope` in `DataTable`, `/transaksi`, `/produk`, `/kasbon/[id]` and `/struk`; `role="alert"` on every form error (`field.tsx:55`), dialog error and page error including `/masuk` (the PIN error is a `Field` error); `role="switch"` + `aria-checked` on the PPN toggle (`settings-view.tsx:510-511`); modal focus trap, Esc suppression while submitting, and focus restore (`modal.tsx:44-95`); focus-on-first-invalid in `product-fields.tsx:89-94`, `member-form-modal.tsx:52`, `kas-entry-modal.tsx:73`, `settings-view.tsx:98`, `setup-form.tsx:32-34`; `lang="id"` and per-route `title`; `/kasir` sr-only `h1`, `role="search"`, `role="region" aria-label="Keranjang"`, 44px coarse steppers, 300ms debounced `aria-live` cart total; `/masuk` keypad button labels (`Angka 7`, `Hapus semua`, `Hapus satu digit`); two-live-region ceiling on every screen (one result/status region plus the toast region); `/laporan` `tfoot` `Total` with `th scope="row"` and `aria-hidden` bars with printed values.

---

## Axis C — code review against repo conventions and architecture §9

| ID | Severity | File:line | Finding | Evidence | Suggested fix |
| --- | --- | --- | --- | --- | --- |
| C1 | Medium | `src/app/actions/stock.ts:26` | Opname reasons are only enforced in the browser. The server accepts `keterangan` down to 0 characters, so a `koreksi` movement can be written with no reason, which the spec forbids. | `spec.md:375`: "one `koreksi` movement per Produk … and a required `keterangan`". Action: `text(input?.keterangan ?? '', { field: 'keterangan', max: 200, min: 0 })`. The 8-character rule lives only in `opname-form.tsx:98` (`if (alasan.trim().length < 8) blockers.push(...)`). Compare `sales-void.ts:22` and `kasbon.ts:120`, which pass `min: 8` server-side. | Pass `min: 8` in the action (matching the form), and keep the message in the Indonesian error map. |
| C2 | Low | `src/lib/stock.ts:166` | Kulakan writes today's business date with an inline `(now() at time zone 'Asia/Jakarta')::date` instead of `businessDate()`. Same value today, but the timezone literal now exists in two places and the write path no longer goes through the single TZ seam. | `date.ts:1-4`: "the single place the business timezone is applied"; `createKulakan` inserts `tanggal` from the inline cast while every other posting (`sales-checkout.ts`, `sales-void.ts`, `kasbon.ts`, `kas.ts`) passes `businessDate()`. | Compute `const tanggal = businessDate()` in the action and pass it as a parameter, as the other posting functions do. |
| C3 | Low | `src/lib/stock.ts:91-92`, `src/app/actions/stock.ts:42` | `adjustStock` accepts an `actor` argument the caller must supply, and never reads it; the JSDoc says the ledger has no actor column, so the parameter is dead plumbing that implies attribution that does not exist. | Signature requires `actor: string`; body uses only `produkId`, `counted`, `keterangan`. The action passes `actor: session.actor`. | Delete the parameter and the argument (or add the column the comment says is missing — deletion is cheaper). |

Verified as conformant and therefore not filed: every `tanggal` write uses `businessDate()` except C2; `created_at`/`tanggal` rendering goes through `formatDateTime`/`formatTanggal` in `Asia/Jakarta`; `sql.transaction`/`runBatch` atomicity for checkout, void, kasbon payment, kulakan, opname and close; stock guard `p.stok >= v.qty or izinkan_stok_minus` (`sales-checkout.ts:345-346`); the entire architecture §9.1 kas matrix (tunai = `total`, non-cash = none, kasbon DP = `dibayar`, void tunai = `total` on today's date, write-off = none, kulakan = `keluar`, close = no posting); `readBatch` destructuring in all 11 call sites; parameterised SQL throughout `lib/` (no interpolated user input); Indonesian error mapping via `dbError`/`AppError` with no stack traces; no `any`/`as any` under `src/`; `hitungTotals` client preview matches `computeSaleTotals` rounding; duplicate-`produk_id` kulakan rejection; discount above subtotal rejected (`DISKON_TERLALU_BESAR`), not clamped; `TOTAL_BERUBAH` reconciliation after the lines insert; `stock_movements_void_once_idx` makes a second void abort; `SETUP_DITUTUP` on the `WHERE NOT EXISTS` insert and `/setup` `notFound()` once configured; cookie flags (`httpOnly`, `sameSite=lax`, `secure` outside dev) and the 5-failures/5-minutes throttle.

---

## Verdict

**0 Critical, 1 High, 6 Medium, 4 Low** — 11 findings.

- Critical: none. No data-loss, money-persistence or authorisation defect was found; checkout, void, kasbon and close are atomic, guard-checked and idempotent.
- High: **A1** (dashboard profit excludes PPN and disagrees with `/laporan` on the same day).
- Medium: A2, A3, B1, B2, B3, C1.
- Low: A4, B4, B5, C2, C3.

The one High is a reporting-definition split, not a ledger defect: fix A1 before the owner compares dashboard and report totals on a PPN-enabled day.

### Not verifiable statically

- Browser rendering and layout: skeleton geometry, 320px receipt sheet, the 1024px register cutoff notice, sticky save bar and overflow/scrolling behaviour.
- Screen-reader output: announcement order, `role="tab"` without a panel, the cart line's focusable `li`, live-region politeness in practice.
- Print preview and physical output: `@page` 58mm/80mm rules, ESC/POS byte stream on real Bluetooth hardware, `VOID` watermark rendering.
- Touch-target geometry on real hardware (`pointer: coarse` 44px steppers, 56px tiles) — CSS was read, not measured.
- Live concurrency: the serializable-retry path on 40001/40P01, double-void and kasbon overpayment races, and the `TOTAL_BERUBAH` interleaving detector were reasoned from code, not exercised against a database. Database tests under `tests/db/` were not run (they need a live Postgres).
