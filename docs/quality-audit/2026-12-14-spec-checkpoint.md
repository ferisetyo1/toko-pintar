# Findings — spec checkpoint (stage 6), toko-pintar-pos

Checkpoint: pre-implementation plan audit, 2026-12-14. Read-only. No artifact was modified.
Evidence paths are relative to the repo root. `spec:` = `.scratch/toko-pintar-pos/spec.md`,
`design:` = `design.md`, `arch:` = `architecture.md`, `tNN:` = `issues/NN-*.md`.

Line numbers refer to the state of each file on 2026-12-14.

---

## Baseline facts established before the audit

- `src/` contains only `app/{layout.tsx,page.tsx,globals.css,favicon.ico}` — no domain code, no `db/`,
  no `src/lib/`, no `src/proxy.ts`. Nothing to execute; no tests run.
- `package.json` has no `test`, `db:setup` or `db:seed` script; ticket 01 owns those (`t01:16-17`).
  Dependencies match the spec exactly (`@neondatabase/serverless@^1.2.2`, Next 16.5.1, React 19.3.1).
- `.env.local` exists and `.gitignore` covers `.env*`; no secret is committed. No finding.
- Story coverage: all 100 user stories name at least one owning ticket. No story is orphaned.
  Two are under-specified in acceptance criteria only (QA-026, QA-023).

---

## Critical

### QA-001 — The kas book records the customer's gross tender, not the cash kept

- **Axis:** money / correctness
- **Evidence:** `spec:326-331` ("Insert exactly one `kas_entries` row when `dibayar > 0` … `nominal = dibayar`");
  `arch:771-777` (S6, same rule); `arch:682` (`kembalian = $dibayar - total` — `dibayar` is gross);
  `adr/0004:24-27` ("`tunai` = the tender (≥ total, change = `dibayar - total`)");
  `t03:52` ("exactly one kas `masuk` when `dibayar > 0`"), `t06:44` ("one kas `keluar` equal to `dibayar`").
- **Impact:** a tunai sale of Rp 30.000 paid with Rp 50.000 posts `kas_entries.nominal = 50000` while the
  drawer gains Rp 30.000. Every cash sale overstates the derived balance by its kembalian; story 13
  ("matches what I expect in the drawer"), 67 ("expected drawer can be read directly") and 72 ("a short
  drawer is caught the same night") fail by construction, and `saldo_tercatat` is wrong on every day that
  gave change. The void's `keluar = dibayar` cancels the error only when the sale is voided; a completed
  day stays overstated.
- **Classification:** Confirmed defect (arithmetic is explicit in the cited SQL; not executed because no
  implementation exists).
- **Recommendation:** post the net amount retained: `nominal = least(dibayar, total)` — `total` for
  `tunai`, `dibayar` for `kasbon` (no change is given on a kasbon DP), `total` for the other methods.
  Apply the same expression to the void's `keluar`. Amend `spec:326-331`, `arch:771-777`, `adr/0004:24-27`,
  `t03:52`, `t06:44`. Verification: `sales_total - sales_kembalian` equals the sale's kas `masuk` nominal
  for every seeded tunai sale; add it to `t11`.
- **Blocking:** yes — the rule goes into the code of tickets 03 and 06.

### QA-002 — The register route group has no server-side session check

- **Axis:** security / correctness
- **Evidence:** `t03:13` defines `(kasir)/layout.tsx` as a full-bleed grid with header, `<main>` and no
  `requireSession()`; `t03:71` describes the page reading "settings, active products, and categories in one
  `readBatch`" with no guard. `arch:977-981` names only `(app)/layout.tsx` as layer 2 ("A page cannot read
  data without it"), and `arch:973-976` says `proxy.ts` is "optimistic only". `design:261` requires every
  route except `/masuk` and `/setup` to redirect when unauthenticated, and `t01:20` never states the proxy
  matcher, so `(kasir)` coverage is unproven.
- **Impact:** an unauthenticated `GET /kasir` can render the full product catalog, every harga_jual and
  harga_modal-derived figure, the shop name and the kas balance in the register header — story 9 ("no data
  is readable without the PIN") fails. The same pattern is at risk for `(print)`, which `t06:63` guards only
  with an optional "in the print layout **or** the page itself".
- **Classification:** Confirmed defect in the plan (the guard layer does not cover the route group).
- **Recommendation:** first line of `(kasir)/layout.tsx` is `await requireSession()`; make `(print)/layout.tsx`
  the same, unconditionally. Record in `arch:969-984` that the authority is "every route group layout plus
  every action", not `(app)` alone. Verification: unauthenticated `curl /kasir` and `/struk/<id>` return a
  redirect, not HTML; add both to ticket 12's keyboard/auth pass.
- **Blocking:** yes — one line in ticket 03's layout, but it is a data-exposure requirement.

---

## High

### QA-003 — QRIS/transfer/debit receipts are mixed into the drawer balance

- **Axis:** money / correctness
- **Evidence:** `arch:774-777` (S6 posts `kategori = metode` for every metode when `dibayar > 0`);
  `arch:925-927` (`closeKas` sums the whole `kas_entries` ledger as `saldo_tercatat`); `spec:70`
  ("kas balance … matches what I expect in the drawer"), `spec:141` ("a short drawer is caught the same
  night") versus `spec:163` (method split exists because "cash actually moved") and `GLOSSARY.md:17`
  ("every `masuk` and `keluar` of money, whether or not it came from a sale").
- **Impact:** a shop that takes one QRIS payment per day has a `saldo_tercatat` that includes money never in
  the drawer, so every daily close shows a phantom shortfall. The model has no cash/non-cash distinction, and
  story 74's "one number for the same moment" is true but the number answers neither question.
- **Classification:** Confirmed defect (design-level contradiction between the drawer promise and the ledger
  content).
- **Recommendation:** decide explicitly and write it down: either (a) keep all receipts in `kas_entries` but
  add a drawer scope (`tunai` + `kasbon` DP only) to `saldo_tercatat`/the close, or (b) add
  `kas_entries.simpan_di` (`laci`/`rekening`) and close on `laci`. Either is one column or one `WHERE`.
  Affects `t07` (close + labels), `t09` (kas summary) and `t03`/`t06` (posting).
- **Blocking:** no, but it changes two tickets' contracts and must be settled before 03/06/07/09 start.

### QA-004 — Voids and kasbon payments can be dated into an already-closed day

- **Axis:** money / concurrency
- **Evidence:** `arch:822` (void S4 inserts the kas `keluar` with the **sale's** `tanggal`); `t08:65`
  ("`kasbon_payments.tanggal` is a business date from `businessDate()` **unless the user picks one**");
  `arch:922-928` (`saldo_tercatat` is frozen into `kas_closures` at close time).
- **Impact:** a sale closed on the 13th and voided on the 14th changes the 13th's derived balance after its
  `kas_closures` row was written; the stored `selisih` and `saldo_tercatat` are now stale with no
  invalidation path, and `UNIQUE(tanggal)` means it can never be corrected. Story 73 ("re-closing cannot
  erase a recorded discrepancy") is defeated in effect.
- **Classification:** Confirmed defect.
- **Recommendation:** reversal and payment rows carry `businessDate()` (the day the money moves), and keep
  `ref_id` for the link. If a historical date is genuinely needed, reject it when a `kas_closures` row
  exists for that `tanggal` (`SUDAH_DITUTUP`). Add a DB test: void a sale whose date is closed → the closure
  row is unchanged and the reversal lands today.
- **Blocking:** no, but it is a posting rule — settle before 06 and 08 start.

### QA-005 — A kasbon down payment above the total is silently clamped instead of rejected

- **Axis:** money / correctness
- **Evidence:** `arch:679-682` — for `metode='kasbon'`, `dibayar = least($dibayar, total)` and `kembalian = 0`;
  `spec:308-309` requires validation "`kasbon`: `0 ≤ dibayar ≤ total`". Because of the clamp, the
  `sales_dibayar_check` constraint can never fire for a kasbon sale.
- **Impact:** a client (or a buggy UI) sending `dibayar = 40.000` against `total = 30.000` gets a committed
  sale recorded as fully paid with a Rp 30.000 kas row, `sisa = 0`, no kembalian and no error. The Rp 10.000
  the customer actually handed over is unrecorded — a real drawer surplus with no trace, and a sale silently
  becoming non-kasbon.
- **Classification:** Confirmed defect (derived from the cited SQL, not executed).
- **Recommendation:** replace the clamp with `select tp_assert($dibayar <= (tot.subtotal - tot.diskon +
  tot.ppn_nominal), 'BAYAR_KURANG')` before the insert, or drop the `least(...)` and let
  `sales_dibayar_check` reject it (mapped to `BAYAR_KURANG`). Test both in `t11`.
- **Blocking:** no, but it is in ticket 03's batch.

### QA-006 — Duplicate `produkId` lines are merged only in the browser

- **Axis:** data integrity / security (trust boundary)
- **Evidence:** `arch:748-752` — "Cart lines are merged by `produkId` before the batch is built … because
  `UPDATE … FROM` has undefined behaviour when the source produces two rows for the same target row"; the
  merging happens in `t03:34` ("Merge lines by `produkId` before building the payload"), i.e. client-side.
  The `createSale` action contract (`arch:598`) validates shape only; `lib/validate.int` has no uniqueness
  primitive (`arch:250-257`).
- **Impact:** a direct POST (actions are reachable without the UI, `arch:979-981`) with the same `produkId`
  twice makes S3's `UPDATE products … FROM v` pick one of the two qty values arbitrarily while S1/S2 count
  both lines, so `sales.subtotal`, the stock decrement and `Σ qty_delta` can disagree and
  `v_stok_rekonsiliasi` goes non-zero. S4 only compares movement count to `n`, so it can pass.
- **Classification:** Confirmed defect (the undefined-behaviour case is acknowledged in the doc but not
  closed on the server).
- **Recommendation:** reject duplicates in the action (`new Set(produkIds).size === lines.length`, error
  `VALIDASI`), or aggregate with `group by produk_id` inside S1/S2/S3. Add the rejection to `t11`.
- **Blocking:** no, but it changes `t03`'s batch.

### QA-007 — The negative-stock override is still three-way contradictory

- **Axis:** correctness / process
- **Evidence:** `spec:93-94` and `spec:173` (stories 33/34/95 require a toggle) versus `spec:529` (Comments:
  "Sales are blocked when stok is insufficient. **No override in v1**; Opname/koreksi is the repair path");
  `arch:1223-1229` keeps `izinkan_stok_minus` and flags the read for the gate; `design:1190` defaults to
  building the toggle; `t03:39,54` and `t10:31,42` implement it.
- **Impact:** a money/stock safety rule (may a sale drive stok negative?) is decided three ways in the
  artifacts of record. The implementation currently follows the stories, which is the safest reading, but the
  spec's own Comments table says the opposite and nobody has ruled. Every later audit will re-litigate it.
- **Classification:** Contradiction requiring an owner decision (not a code defect).
- **Recommendation:** the gate records the ruling here: **stories win — the toggle ships, default `false`**,
  because `app_settings.izinkan_stok_minus` is in the schema and the guarded update already reads it, so
  removing it later is a one-line change while adding it back is a migration. Amend `spec:529` to say
  "off by default, toggle in Pengaturan". Verification: `t10` AC5 already covers it; add the default-blocked
  path to `t11` (see QA-011).
- **Blocking:** no — implementation is consistent and safe by default.

### QA-008 — `nilaiStok()` has no owning module, yet two tickets import it

- **Axis:** parallel implementation safety
- **Evidence:** `t05:13` and `t05:33` call `nilaiStok()`; `t09:17,37` say "`nilaiStok` comes from 01 and is not
  duplicated"; `t01:18,41` lists `nilaiStok` among the functions 01 ships; but `t01:5` (Files owned) has no
  `reports.ts`, `t01:29` forbids 01 from creating `reports.ts` ("owned by … 09"), and `arch:240` puts
  `nilaiStok` **inside** `lib/reports.ts`. Neither `products.ts` nor `stock.ts` is named.
- **Impact:** 05 and 09 are both blocked only by 01 and run in parallel. One implementer will create
  `lib/reports.ts` with `nilaiStok` (following architecture), the other will import it from `products.ts`
  (following ticket 01) — duplicate symbol, or a missing export that fails the build for a ticket that cannot
  edit the other's file.
- **Classification:** Confirmed ownership defect (no line in any artifact fixes the module).
- **Recommendation:** pin it in `t01`: `nilaiStok()` ships in `src/lib/products.ts` (it reads `products`
  only), and `t09` imports it from there; update `arch:240` to match. Same for `searchProducts` (QA-009).
- **Blocking:** not by the letter (01 does claim the export), but it must be pinned before 05/09 start.

---

## Medium

### QA-009 — `searchProducts` is required by 03 but absent from the architecture API

- **Evidence:** `t01:18,41` ("`searchProducts(q)` = `LIMIT 60` … Tickets 03, 04, 05 and 09 import these"),
  `t03:14` (client-side filter over a preloaded grid, needs the payload), but `t01:18` also demands
  "signatures exactly per architecture §1" and `arch:210-219` (`products.ts`) lists no `searchProducts`.
- **Impact:** the foundation ticket can be implemented exactly as architecture specifies and still leave 03
  without its data function — a build break discovered at integration.
- **Recommendation:** add `searchProducts(q: string): Promise<ProductGridRow[]>` to `arch:210-219` with the
  `LIMIT 60` contract.

### QA-010 — Story 74's "one number" is enforced by three copies of the same SQL

- **Evidence:** `t02:29` ("keep the SQL in `dashboard.ts`; do not import `lib/kas.ts`"),
  `t07:28` ("02/09 … keep their own SQL to stay parallel-safe; the **expression** must be identical"),
  `t09:36`; `arch:183` defines `kas.balance` as the single source. `t11:47` only checks `/kas` against an
  expectation, never that the three modules agree.
- **Impact:** the product promise most likely to be re-litigated at stage 8 (dashboard kas ≠ laporan kas on a
  range boundary) has no automated guard and three independent implementations that a later edit can drift.
- **Recommendation:** keep the modules separate but have 01 export one SQL fragment constant
  (`KAS_BALANCE_SQL`) from `lib/kas.ts`… which 02/09 cannot import without a dependency. Lighter: add a test
  to `t11` that runs all three exported queries and asserts equality for the seeded dataset.

### QA-011 — Ticket 11 omits the three riskiest seams

- **Evidence:** `t11:14-18` lists checkout, void, kulakan, opname, kas-close and kasbon tests. Absent:
  (a) a negative-stock checkout rejected under `izinkan_stok_minus = false` (story 33 — the guard in
  `arch:736`), (b) a kasbon payment above `sisa` rejected with `SISA_KURANG` (`arch:840-843`),
  (c) the assertion `arch:628-630` promises: "a DB seam test asserts the stored totals equal
  `computeSaleTotals` for the same inputs".
- **Impact:** the stock guard is the one race-sensitive invariant of the checkout path and is tested only by
  a manual click-through (`t03:54,64`); the overpay guard is the money-safety rule of kasbon; and the
  JS↔SQL totals equality — the stated antidote to computing totals twice — is never checked, so the two
  implementations can diverge silently.
- **Recommendation:** add the three cases to `t11` scope and its acceptance list. Each is a few lines against
  the existing helpers.

### QA-012 — Ticket 11 abandons the spec's rollback isolation

- **Evidence:** `spec:451-454` ("each DB test opens its own transaction and rolls back … no truncation"),
  versus `t11:33` ("**Decision:** use (b) — a per-test cleanup batch … executed in `finally`").
- **Impact:** the reason given is correct (the HTTP driver has no interactive session), but the consequence
  is not covered: a test that fails before `finally`, or a cleanup that misses a new table, leaves rows on a
  shared dev branch, and the next run's `v_stok_rekonsiliasi` / running-balance expectations break in a way
  that looks like a product bug.
- **Recommendation:** keep the decision but record the deviation in the spec and make the guard explicit:
  every DB suite starts with a `v_stok_rekonsiliasi` emptiness assert and ends with a row-count snapshot
  compare; a CI run uses a throwaway branch (`t11:27` already says so — enforce it as the only supported mode).

### QA-013 — `computeSaleTotals` clamps where the server rejects

- **Evidence:** `arch:149` (`computeSaleTotals(i) // pure seam, clamp: true`), `arch:148` interface;
  `spec:85`, `spec:698` (discount above subtotal is **rejected**, not clamped); `t03:19,50`.
- **Impact:** the "pure arithmetic seam and the client's preview" (`arch:628`) has different semantics from
  the authority it mirrors. A preview that silently clamps to subtotal shows a plausible total for input the
  server will reject, so the failure appears at posting time instead of at the field — the opposite of
  story 25's intent and of design §8.4's server-confirmed model.
- **Recommendation:** make the clamp a caller choice (`clamp: false` for the checkout path, returning a
  mismatch the UI renders as `Diskon melebihi subtotal`), or drop the option and reject.

### QA-014 — Void versus kasbon: the spec body and the settled comment disagree

- **Evidence:** `spec:345-346` ("reject when … a linked `kasbons` row has any `kasbon_payments` (**void the
  Kasbon first / write it off**)") versus `spec:528` ("allowed when unpaid (the Kasbon is voided with the
  sale)") and `arch:824` (S5 sets `status = 'batal'`). `writeOffKasbon` sets `dihapuskan` (`arch:867`), a
  different state from `batal`.
- **Impact:** the specified escape hatch for a wrong kasbon sale is ambiguous: "void the kasbon first" is not
  an operation that exists (there is no `voidKasbon`), and following it would post a write-off (`dihapuskan`,
  treated as an uncollectible loss) for a sale that was simply wrong. Related edge: if a kasbon was written
  off while its sale was `selesai` and the sale is later voided, S5 filters `status='aktif'`, so a
  `dihapuskan` kasbon survives on a voided sale and appears in no report and no outstanding list.
- **Recommendation:** delete the "void the Kasbon first" clause from the spec body; state the order in one
  line ("void is blocked once payments exist; an unpaid kasbon is set to `batal` by the same transaction") and
  add S5 to also update `dihapuskan → batal` for the voided sale, or explicitly leave it and document why.

### QA-015 — The idempotency replay read has no owner

- **Evidence:** `arch:705-708` and `t03:23` require the action to "re-read the committed sale" on `23505`;
  `t03:22` lists `sales-checkout.ts` exports as `computeSaleTotals`, `computeKembalian`, `createSale` only;
  `t06:18` owns `listSales`/`getSaleDetail`/`getReceipt`, none of which read by `idempotency_key`.
- **Impact:** the replay path is the mechanism behind story 32 ("posts only once") and it depends on a read
  function no ticket names. The most likely outcome is 03 inventing one inside `sales-checkout.ts` while 06
  also owns sale reads — two read paths, one unowned.
- **Recommendation:** add `getSaleByKey(idempotencyKey): Promise<{sale, lines} | null>` to `t03`'s exports
  list, or move the replay read to 06 and block 03 on it (it already is not, so keep it in 03).

### QA-016 — `/login` versus `/masuk` across the artifacts of record

- **Evidence:** `arch:37,587,974` use `/login`; `design:215,243,261` and `t01:20,22,39` use `/masuk`;
  `t01:39` explicitly overrides architecture ("design §3.3 route name wins … keep `/masuk` everywhere").
- **Impact:** four files disagree on the redirect target that guards every route (story 9). Any implementer
  reading architecture first writes `/login`; `requireSession()`, `proxy.ts` and `next=` building then
  disagree and an unauthenticated navigation lands on a 404.
- **Recommendation:** update `arch:37,587,974` to `/masuk` and add a one-line note that the design route map
  wins over the architecture sketch.

### QA-017 — `/pelanggan` is a route in the architecture that no ticket builds

- **Evidence:** `arch:45` (`(app)/pelanggan/page.tsx` in the module map) and `arch:605`
  (`addCustomer` revalidates `/pelanggan`); `design:219` and `t08:25` explicitly remove the route ("no
  `/pelanggan` route; the Kasbon page's second tab is the directory"); no ticket owns the file.
- **Impact:** an unowned page in the plan, plus a `revalidatePath` target that does not exist. Harmless at
  runtime but it will be implemented by someone following architecture, adding a second pelanggan screen that
  the design deliberately dropped.
- **Recommendation:** delete the route from `arch:45` and `/pelanggan` from `arch:605`'s revalidate list
  (`/kasbon` already covers the tab).

### QA-018 — The print route's location and guard are inconsistent across three artifacts

- **Evidence:** `arch:48` puts the receipt at `(app)/struk/[id]/page.tsx` ("inside `(app)` and therefore
  requires a session", `arch:1049`); `t06:5,17` puts it in a new `(print)` group with `print.css` and says to
  "call `requireSession()` in the print layout **or** the page itself" (`t06:63`); `design:1182` says
  `(print)/layout.tsx` is "empty except `@page` rules in `globals.css`", while `t06:17,65` owns `print.css`
  and forbids editing `globals.css`.
- **Impact:** the only receipt surface that carries customer names and shop takings is guarded by an
  optional instruction in one ticket, and two artifacts disagree about where its CSS lives — a likely
  merge conflict with ticket 01/12 (both own `globals.css`).
- **Recommendation:** architecture adopts `(print)`, states the layout guard as mandatory (see QA-002), and
  `design:1182` is corrected to `(print)/print.css` imported by `(print)/layout.tsx`.

### QA-019 — `INV-` survives in the design and in ticket 03's copy

- **Evidence:** `arch:517` resolves the prefix to `TP-YYYYMMDD-NNNN`; `design:181,620,653-655,673,701,935,1150`
  still print `INV-`; `t03:18` hedges ("`INV`/`TP` number in mono"); `t06:15` requires the user to type the
  `no_struk` to confirm a void.
- **Impact:** the register, the receipt, the void confirmation and the design's screenshots would disagree on
  the number the owner reads aloud. The typed-confirmation gate (`design:1102`) fails if the UI shows `INV-`
  and the row is `TP-`.
- **Recommendation:** pick `TP-` (architecture's documented deviation, task constraint) and replace every
  `INV-` in `design.md` and `t03:18`. One sed, but it must happen before 03 and 06 write copy.

### QA-020 — Login throttle: 10 minutes or 5?

- **Evidence:** `spec:229-231` ("5 failures per **10** minutes"); `spec:531` (Comments: 5 minutes);
  `adr/0002:35`, `arch:100,1012`, `t01:37,56` (5 minutes).
- **Impact:** the security parameter of story 5 has two values in the spec alone. Implementation follows 5
  minutes (three artifacts agree), so the risk is a stale spec read at stage 8 and a test written against
  10 minutes.
- **Recommendation:** amend `spec:229-231` to 5 minutes and note that the Comments table superseded it.

### QA-021 — Ticket 12 is not blocked by ticket 11, but depends on it

- **Evidence:** `t12:4` (`Blocked by: 02, 03, 04, 05, 06, 07, 08, 09, 10`) versus `t12:50` (`npm run test`
  must pass) and `t12:58` ("Ticket 11's suites must still pass untouched").
- **Impact:** 12 can start on the frontier while 11 is still open; `npm run test` then passes vacuously
  (01's script with no test files), and 12 is declared done against a suite that does not exist yet.
- **Recommendation:** add `11` to `t12`'s `Blocked by:`.

---

## Low

### QA-022 — Opname on a missing or archived product silently succeeds

- **Evidence:** `arch:906-913` (`cur` is empty when the product does not match → `coalesce(…, 0)` → delta 0,
  no movement, no error) versus `arch:593` which lists `PRODUK_TIDAK_VALID` as `adjustStock`'s failure code.
- **Impact:** a stale `/stok/opname?produk=<id>` link on an archived product reports success and records
  nothing — a "saved" count that did not happen, which is exactly the class of silent failure story 99 aims at.
- **Recommendation:** add `select tp_assert(exists(select 1 from products where id = $produkId and not
  arsip), 'PRODUK_TIDAK_VALID')` as the first statement.

### QA-023 — The session cookie has no `maxAge`

- **Evidence:** `spec:226-228`, `arch:988-994`, `t01:37` specify value, `HttpOnly`, `SameSite=Lax`, `Secure`,
  `Path=/`, `exp = iat + 12h` — but never `maxAge`/`Expires`. Story 6 says the session must survive "a reload
  and a closed tab"; `t01` AC7 tests only a reload.
- **Impact:** without `maxAge` the cookie is a session cookie and dies when the browser closes, so the 12h
  `exp` is unreachable in the one case the story cares about (a counter device that is shut down at night).
- **Recommendation:** set `maxAge: 43200` alongside `exp` so cookie lifetime and token lifetime agree, and
  add "close the browser and reopen" to `t01`'s AC7.

### QA-024 — The per-IP throttle lets five typos lock the shop out

- **Evidence:** `arch:1011-1014` (5 failures / 5 minutes per `x-forwarded-for` first hop), `t01:56`
  (the sixth attempt is refused with a countdown).
- **Impact:** on the single counter device, a cashier who fumbles the PIN five times is locked out of the app
  for five minutes with a queue in front of them — an availability failure of the login screen, story 3/4's
  "seconds" promise.
- **Recommendation:** accepted as-is for v1 (ADR 0002), but state it: after a successful login the counter
  clears (already true); consider a shorter window (60s) for the third attempt or a per-session escape. At
  minimum, record it as a known risk in `adr/0002` rather than only the expiry/redeploy caveat.

### QA-025 — A written-off or cancelled kasbon leaves no trace in any report

- **Evidence:** `arch:1202-1209` (open question, three options), `t09:28` ("do not invent one"),
  `arch:867` (write-off posts no kas row).
- **Impact:** story 82's write-off and story 85's laba are unreconcilable: a Rp 300.000 uncollectible debt
  changes no figure anywhere, so "laba" overstates profit by the write-off with no line to explain it.
- **Recommendation:** leave the default (no invention, documented) but close the question before stage 8; the
  cheapest correct option is a `kas_entries` row with `kategori='piutang_dihapuskan'` excluded from the drawer
  scope (which QA-003's decision already introduces a scope for). Not a v1 blocker.

### QA-026 — Story 49's register-tile low-stock badge is designed but not in ticket 03's acceptance

- **Evidence:** `design:561` ("Stok badge: `stok ≤ stok_minimum` → `warning` bg/`warning-ink`; `stok = 0` →
  `danger` soft + `opacity-60`, `aria-disabled`"); `t03:14` describes the tile as "nama, harga, stok badge"
  and `t03:54` covers only the zero-stock case. Ticket 04's AC1 covers the table rows.
- **Impact:** the "low stok visible without a report" promise (story 49) is tested on rows but not on the tile
  the cashier actually sees, so a warning badge that never renders would pass every acceptance criterion.
- **Recommendation:** add one line to `t03`'s AC: a product at `stok ≤ stok_minimum` shows the warning badge on
  its tile.

### QA-027 — `revalidatePath('/struk/[id]')` is not a valid target

- **Evidence:** `arch:590` (`saveSettings` revalidates `/pengaturan`, `/struk/[id]` (layout), `/`), `t10:29`
  ("and the struk layout path").
- **Impact:** the literal string with a dynamic segment matches no route, so the change is a silent no-op. The
  footer would appear on the next print only because `/struk/[id]` reads per request anyway, so the practical
  risk is that the omission is mistaken for a caching bug later.
- **Recommendation:** drop the line, or call `revalidatePath('/struk/[id]', 'page')` with the type argument.

### QA-028 — `setupShop`'s signature and its action arguments disagree

- **Evidence:** `arch:108` (`setupShop(i: { namaToko: string; pinHash: string; kasirNama: string })`) versus
  `arch:586` (`setupShop` action args `{ namaToko, pin }`) and `design:244`/`t01:22` (setup form = nama toko +
  PIN + confirm, no cashier name).
- **Impact:** a small type mismatch that will surface as a compile error during ticket 01; more importantly it
  leaves the first sales attributed to the schema default `'pemilik'` until someone visits Pengaturan, which is
  correct by design (`arch:314`) but not obviously intended.
- **Recommendation:** drop `kasirNama` from the `setupShop` signature and let the column default apply, or add
  the field to the setup form and say so in the design.

---

## What the audit could not verify

- Whether the Neon HTTP driver's `sql.transaction` rejects a batch whose **last** statement is a `select` after
  a data-modifying CTE (the S4/S5 asserts rely on raising, so this is fine) and whether `isolationLevel`
  accepts `'Serializable'` in `@neondatabase/serverless@1.2.2` — the package is installed but no code uses it
  yet; verify at first use.
- The claim in `arch:1000-1004` that Next 16's built-in Origin check plus `SameSite=Lax` is sufficient CSRF
  defence for Server Actions. Accepted as documented; not independently reproduced.
- Real-device behaviour of `window.print()` at 80mm and of `@page` under the 58mm degradation — visual, stage 8.
- Whether `x-forwarded-for`'s first hop is unforgeable on the target Vercel project — documented as a platform
  guarantee (`arch:1013`), not verified against this deployment.

## Recommendation order

1. QA-001 and QA-002 — amend the posting rule and the guard, then this checkpoint can pass.
2. QA-003, QA-004, QA-005, QA-006 — settle before tickets 03, 06, 07, 08 start (shared contracts).
3. QA-008, QA-009 — pin the two shared symbols before 05 and 09 start.
4. QA-007 — record the owner ruling so the contradiction stops resurfacing.
5. QA-011, QA-012 — extend ticket 11 before it starts.
6. The documentation drift (QA-016, QA-017, QA-018, QA-019, QA-020) — one commit, before any ticket copies
   the wrong string into UI code.

---

# Re-check 2026-12-14

Read against the amended artifacts only: `arch:1233-1292` (§9, declared authoritative over every other
document), `spec:537-562`, `design:1280-1346` (§13), and the `## Amendment` block in tickets
01, 02, 03, 04, 06, 07, 08, 09, 10, 11, 12 plus the new `issues/13-member.md`. Ticket 05 carries no amendment
and needs none. No artifact was modified by this re-check.

**Result: 25 FIXED, 2 PARTIAL, 1 STILL OPEN; 11 new findings (2 High, 5 Medium, 4 Low).**
No Critical remains. Verdict moved from FAIL to **PASS WITH FINDINGS**; two High findings still block
specific tickets (03, 06, 08, 13), not the plan.

## Prior findings

| ID | Status | Evidence in the amended text |
| --- | --- | --- |
| QA-001 Critical — gross tender in the kas book | **FIXED** | `arch:1243` "Penjualan `tunai` … `total` (money kept, **not** `dibayar`)"; restated `spec:558`, `t03:82`. |
| QA-002 Critical — no session gate on `(kasir)` | **FIXED** | `arch:1274` "Every route group layout (`(app)`, `(kasir)`, `(print)`) calls `requireSession()` as its first statement"; applied in `t03:85`. |
| QA-003 High — non-cash in the drawer balance | **FIXED** | `arch:1244` "`qris`/`transfer`/`debit` → **none**"; `arch:1252` "`saldo_tercatat = SUM(kas_entries)` is the expected drawer"; `t02:66`, `t07:69`, `t09:74`. |
| QA-004 High — postings into a closed day | **FIXED** | `arch:1256` "reversal posts on **today's** business date … Reject any posting (void, kasbon payment, manual entry) … `SUDAH_DITUTUP`"; `t06:73`, `t08:74`, `t07:71` (no user-picked date). Residual scope gap split out as QA-035. |
| QA-005 High — kasbon DP silently clamped | **FIXED** | `arch:1254` "**reject** `dibayar > total` with `BAYAR_KURANG`; never clamp"; `t03:87`. |
| QA-006 High — duplicate `produk_id` merged only client-side | **FIXED** | `arch:1262` "rejected server-side with `VALIDASI` … not merged"; `t03:86`. |
| QA-007 High — stok-minus contradiction | **FIXED** | `arch:1265` "the toggle ships … default `false` … Stories 33/34/95 win"; `spec:558` "this supersedes the 'no override in v1' line in Comments". |
| QA-008 High — `nilaiStok` had no module | **FIXED** | `arch:1278` "`nilaiStok()` and `searchProducts()` ship from `lib/products.ts`"; `t01:86`, `t09:73`. |
| QA-009 Medium — `searchProducts` missing from the API | **FIXED** | Same line `arch:1278`; `t01:86`. |
| QA-010 Medium — three copies of the kas balance | **PARTIAL** | Semantics are now pinned identically (`arch:1252`, `t02:66`, `t07:68`, `t09:74`), but no test asserts the three queries agree; `t11:68-69` lists the new suites and omits it. |
| QA-011 Medium — ticket 11 missed the risky seams | **FIXED** | `t11:68` adds net cash posting, duplicate `produk_id`, DP above total, payment above `sisa`, negative stock both ways, void-after-close, JS↔SQL totals, member/`waHref`. |
| QA-012 Medium — ticket 11 dropped rollback isolation | **FIXED** | `t11:69` records the deviation and adds the before/after guard (`v_stok_rekonsiliasi` empty, row-count snapshot). |
| QA-013 Medium — `computeSaleTotals` clamped | **FIXED** | `arch:1263` "**rejects** `diskon > subtotal` (no clamp)". |
| QA-014 Medium — void vs kasbon contradiction | **FIXED** | `arch:1256` "An unpaid linked kasbon becomes `batal` in the same batch (including one in `dihapuskan`). A kasbon with payments blocks the void"; `t06:74`. |
| QA-015 Medium — replay read unowned | **FIXED** | `arch:1266` "`getSaleByKey(idempotencyKey)` lives in `lib/sales-checkout.ts` (ticket 03)"; `t03:88`. |
| QA-016 Medium — `/login` vs `/masuk` | **FIXED** | `arch:1270` "Login route is `/masuk` everywhere (`/login` above is stale)". |
| QA-017 Medium — `/pelanggan` with no owner | **FIXED** | `arch:1273` "No `/pelanggan` route"; replaced by `/member` (`arch:1292`). Replacement introduces QA-034 and QA-033. |
| QA-018 Medium — print route placement/guard/CSS | **FIXED** | `arch:1272` "`(print)/layout.tsx` calling `requireSession()` unconditionally and importing `print.css` … No `globals.css` edits from 06/12"; `t06:75`. |
| QA-019 Medium — `INV-` copy | **FIXED** | `arch:1271`, `design:1344-1346` "Every `INV-` in this document is stale", `t03:88`, `t06:78`, `t12:74`. |
| QA-020 Medium — throttle 10 vs 5 minutes | **FIXED** | `arch:1276` "5 failures / **5 minutes**, cleared on success"; `spec:558`. |
| QA-021 Medium — ticket 12 not blocked by 11 | **FIXED** | `t12:72` `Blocked by: … 10, **11**, 13` (header `t12:4` still stale, superseded). |
| QA-022 Low — opname on a missing product no-ops | **FIXED** | `arch:1279` "`adjustStock` first asserts the product exists and is not archived (`PRODUK_TIDAK_VALID`)". |
| QA-023 Low — cookie had no `maxAge` | **FIXED** | `arch:1277` "`maxAge: 43200` (12h) alongside the token `exp`"; `t01:85`. |
| QA-024 Low — per-IP throttle self-DoS | **STILL OPEN** | Unchanged: `arch:1011-1014` and `adr/0002:35` still key the counter on `x-forwarded-for`; no amendment addresses the five-typo lockout. Accepted risk, non-blocking, still unrecorded as one. |
| QA-025 Low — write-off invisible in reports | **FIXED** | `arch:1258` "reported as its own line in Laporan ('piutang dihapuskan')"; `t09:75` adds the line; `t08:77`. |
| QA-026 Low — story 49 tile badge absent from ticket 03 | **PARTIAL** | `t03:89` asserts "low-stock tile badge is in AC", but the AC list is unchanged (`t03:46-59`) and still covers only the zero-stock case. The claim is not backed by a criterion. |
| QA-027 Low — invalid `revalidatePath('/struk/[id]')` | **FIXED** | `arch:1280` "`saveSettings` revalidates `/pengaturan`, `/`, `/kas`, `/member`; not a dynamic literal"; `t10:69`. |
| QA-028 Low — `setupShop` signature mismatch | **FIXED** | `arch:1275` "`setupShop({namaToko, pin})`; `kasir_nama` keeps its column default"; `t01:85`. |

## New findings introduced by the amendment

### QA-029 — High — `sales.member_id` duplicates `sales.pelanggan_id`, and the kasbon path still reads the old column

- **Axis:** correctness / data model (blocks tickets 01 schema, 03, 08, 13)
- **Evidence:** `arch:378` `pelanggan_id text references pelanggan(id)`; `arch:391`
  `constraint sales_kasbon_pelanggan_check check (metode <> 'kasbon' or pelanggan_id is not null)`;
  `arch:454` `kasbons.pelanggan_id text **not null**`; `arch:783` the kasbon row is built
  `select $kasbonId, pelanggan_id, … from sales`; `arch:1287` adds "`sales.member_id` nullable FK →
  `pelanggan(id)`. Optional on every sale; **required for `kasbon`**". No line states that `member_id` and
  `pelanggan_id` are the same value, that one replaces the other, or which one `/member` and
  `/transaksi?member=` read.
- **Impact:** two concrete failures. A kasbon sale that writes only `member_id` (the new rule) violates
  `sales_kasbon_pelanggan_check` **and** inserts `NULL` into `kasbons.pelanggan_id` → the sale rolls back with
  a raw constraint error. A sale that writes both can diverge, so `/member`'s "total belanja" (`t13` AC1) and
  the member transaction filter silently omit kasbon sales, and the receipt prints one customer while the debt
  belongs to another.
- **Recommendation:** make it one column. Rename `sales.pelanggan_id` → `sales.member_id` in the §2 DDL, move
  `sales_kasbon_pelanggan_check` and `sales_pelanggan_idx` onto it, and update `arch:783`/S7 to select
  `member_id`. If both must stay, add the sentence "S1 writes `member_id` and `pelanggan_id` with the same
  value; `member_id` is the only column read by `/member` and the Transaksi filter" and a test that asserts
  equality for every kasbon sale. Also state that an archived `pelanggan` still resolves on receipts but is
  excluded from the picker and the default `/member` list (`design:1334`).
- **Blocking:** yes — for tickets 01 (schema), 03 (`createSale`), 08 (kasbon), 13 (aggregate).

### QA-030 — High — ticket 06 imports a component from ticket 03 but is blocked only by 01

- **Axis:** parallel implementation safety
- **Evidence:** `t06:4` `**Blocked by:** 01`; `t06:77` "The three delivery actions … reuse
  `components/receipt/ReceiptActions` **from ticket 03**"; `t03:84` owns
  "`src/lib/receipt.ts`, `src/components/receipt/**`" (and `t03:5`, the Files-owned header, does not list
  them). `t12:70` is the only ticket aware of the full graph.
- **Impact:** 06 and 03 are both on the frontier after 01 and run in parallel. 06's build and typecheck fail
  until 03 lands, so 06 either blocks silently or copies the component and creates two receipt renderers —
  exactly the divergence `t06:30` warns against ("must render identically to what the register panel showed").
- **Recommendation:** add `03` to `t06`'s `Blocked by:` (the receipt read and the receipt actions both depend
  on 03's committed shape), and list `lib/receipt.ts` + `components/receipt/**` in `t03:5`'s Files-owned line so
  the ownership is discoverable without reading the amendment.
- **Blocking:** yes — for starting 06 in parallel.

### QA-031 — Medium — the authoritative DDL block was not amended for the three new columns

- **Evidence:** `arch:1285,1287,1291` add `pelanggan.arsip`, `sales.member_id`, `app_settings.struk_lebar`;
  the `db/schema.sql` block (`arch:298-508`) still has none of them (`app_settings` at `arch:309-324`,
  `pelanggan` at `arch:352-358`, `sales` at `arch:361-397`). `t01:16` still says "`db/schema.sql` **verbatim from
  architecture §2**", and `t01:84` says the columns exist.
- **Impact:** ticket 01 is told to copy §2 verbatim and to add three columns; the two instructions are in
  different documents. The likely outcomes are a missing column (runtime error on the first member sale or
  settings save) or an ad-hoc DDL that differs from the declared types and defaults.
- **Recommendation:** patch the §2 DDL in place (`struk_lebar text not null default '80' check (struk_lebar in
  ('58','80'))`; `pelanggan.arsip boolean not null default false`; the `member_id` column + index per QA-029)
  and delete the prose duplication from `t01:84`.

### QA-032 — Medium — the server-action contract table was not amended for `memberId` or `strukLebar`

- **Evidence:** `arch:598` `createSale` args `{ lines, diskonTipe, diskonInput, metode, dibayar,
  pelangganId?, catatan?, idempotencyKey }` — no `memberId`; `arch:670-687` S1's insert column list has no
  `member_id`; `arch:590` `saveSettings` args end at `izinkanStokMinus` — no `strukLebar`, while `arch:1291` and
  `t10:66` require persisting `app_settings.struk_lebar`. `arch:607` still says "20 actions".
- **Impact:** the table is what implementers code against ("Args (validated)"). A missing `memberId` means the
  picker's selection cannot reach `createSale`; a missing `strukLebar` means the 58/80 switch has nowhere to
  save, and `addMember`/`setCustomerArchived` appear in `t01` but not in the 20-row table that defines
  `revalidatePath` targets.
- **Recommendation:** update `arch:584-607` with `memberId?`, `strukLebar`, `addCustomer`, `updateCustomer`,
  `setCustomerArchived`, and the corrected action count.

### QA-033 — Medium — `/transaksi?member=<id>` is required by ticket 13 but owned by nobody

- **Evidence:** `t13:41` AC6 "Row click lands on `/transaksi?member=<id>` filtered to that member";
  `t06:32` still defines `listSales` filters as "`from`, `to`, `metode`, `q`, `status`" and `t06`'s amendment
  does not add `member`.
- **Impact:** 13 is blocked only by 01 and cannot edit 06's files, so AC6 cannot pass. The alternative is 13
  writing its own sale query — two read paths for the sale list, one with a filter bug.
- **Recommendation:** add `member` to `t06:32`'s filter list and to `arch:153`'s `SaleFilter`, and note that
  archived members remain filterable.

### QA-034 — Medium — the `Member` sidebar item has no owning ticket

- **Evidence:** `design:1286` "Sidebar gains one item after `Kasbon`: `Member` … Ten items total";
  `t13:5` "The sidebar nav item is added by the lead after 01 lands (**do not edit the shell**)";
  `t04`'s amendment says the same; `t01`'s amendment does not mention the nav item even though `t01:5` owns
  `src/app/(app)/_components/shell/**`; `t12`'s amendment does not either.
- **Impact:** `/member` ships with no way to reach it. The nav item is assigned to a non-ticket actor ("the
  lead"), which no acceptance criterion can verify — and `t12`'s a11y pass walks a 9-item sidebar.
- **Recommendation:** add one line to `t01`'s amendment: the shell ships 10 items including `Member`, with the
  `users` icon (see QA-036), and `t01` AC8's "9 items" becomes 10. Remove the "added by the lead" note from
  `t04`/`t13`.

### QA-035 — Medium — the closed-day guard covers reversals, payments and manual entries, but not sales or kulakan

- **Evidence:** `arch:1256` enumerates "any posting (**void, kasbon payment, manual entry**)" for
  `SUDAH_DITUTUP`; `t07:70` repeats "manual entries and reversals"; `t03`, `t06` (sale path) and `t01`
  (`createKulakan`) say nothing about a closed date; `arch:1259` `saldo_tercatat` is frozen at close time.
- **Impact:** the QA-004 fix closes the three paths it names. A sale or a kulakan recorded after the drawer was
  counted still inserts into the closed date, so `kas_closures.saldo_tercatat` no longer equals
  `SUM(kas_entries)` for that date — the same stale-closure consequence, on the most frequent write.
- **Recommendation:** decide and state one rule: either reject every posting for a closed date (sale, kulakan,
  void, payment, manual → `SUDAH_DITUTUP`), or accept and document that a closure is a point-in-time snapshot
  and show "cas setelah tutup" on `/kas`. The first is one `tp_assert` in S6 and the kulakan batch.

### QA-036 — Low — the `Member` nav icon `users` is outside the capped icon set

- **Evidence:** `design:1179` lists exactly 24 symbols and says "That is 24 — the ceiling; anything else reuses
  one of these" (no `users`); `design:1286` specifies "icon `users`"; `t01:46` "`Icon` set is capped at the 24
  symbols listed in design §10".
- **Impact:** a 25th path either silently enters the union (breaking the stated ceiling and the icon-size
  review) or the implementer reuses `hand-coins`, giving Kasbon and Member the same glyph.
- **Recommendation:** add `users` to `design:1179` and raise the ceiling to 25, or specify `hand-coins` for
  Member and a different glyph for Kasbon.

### QA-037 — Low — ESC/POS has no width→column mapping, so 58mm still cuts totals

- **Evidence:** `arch:1291` "`app_settings.struk_lebar` (`'58'|'80'`, default `'80'`) drives ESC/POS width";
  `arch:1290` requires "right-aligned subtotal" lines. Character columns per width are never given.
- **Impact:** story 111 exists so "a 58mm printer does not cut off the totals"; without the mapping the
  implementer guesses, and a 48-column layout on a 32-column printer wraps or truncates the total — the exact
  failure the story asks to prevent.
- **Recommendation:** state `{ '58': 32, '80': 48 }` in `arch:1290` and make `buildEscPos` pad/truncate line
  labels against it.

### QA-038 — Low — the WA link's text encoding and its privacy residual are unstated

- **Evidence:** `arch:1290` `waHref(telepon, text)`; `design:1316` "opens `wa.me` in a new tab … Copy inside
  WhatsApp is the plain struk text". No `encodeURIComponent` requirement, and the receipt text (customer name,
  totals) travels in a URL.
- **Impact:** a footer or discount line containing `%`, `&` or `#` truncates the prefilled message; and the
  full receipt lands in browser history and the WhatsApp URL log, which no ticket acknowledges.
- **Recommendation:** state "`text` is `encodeURIComponent`-encoded; newlines as `%0A`" and record the history
  exposure as an accepted risk (story 107 explicitly wants `wa.me`).

### QA-039 — Low — the mechanical amendment left contradictory bodies behind

- **Evidence:** `arch:774-777` (S6) still reads `'masuk', metode, dibayar`; `arch:37,587` still say `/login`;
  `spec:345-346` still says "void the Kasbon first / write it off"; `design:181,620,653-655` still print `INV-`
  inside the document whose §13.6 declares them stale; `t04`'s amendment is about the member nav item (a
  copy-paste from the shared banner rather than a Produk change).
- **Impact:** none at runtime — `arch:1235` declares §9 authoritative and every ticket that acts on these lines
  carries the corrected rule. The cost is a reader who lands on the old line first, and the effect is visible
  already: `t04` received a member-nav amendment it cannot act on.
- **Recommendation:** leave the bodies, but add a single line under each stale block ("superseded by §9", at
  `arch:774`, `arch:37`, `spec:345`) rather than relying only on the top-of-§9 precedence statement.

## What the re-check could not verify

- Whether `sales.member_id` has a supporting index in any ticket — none states one, and `/member`'s
  "kunjungan / total belanja / terakhir" plus `/transaksi?member=` both scan `sales` by it. At ≤ hundreds of
  thousands of rows it stays acceptable, but it is unstated rather than decided.
- Whether `components/receipt/**` is safe to render on the server (the ESC/POS builder is pure, the actions
  need `navigator.bluetooth`) — the client/server boundary for `ReceiptActions` is not specified in `t03`.
- Bluetooth behaviour against real hardware (service `0x18f0`, characteristic `0x2af1`, ≤100-byte writes) —
  hardware-dependent, must be verified at stage 8. Story 112's browser-print fallback bounds the risk.
