# 01 â€” Fondasi, data layer, auth, dan shell aplikasi

**Status:** ready-for-agent
**Blocked by:** none
**Files owned:** `package.json` (only the `scripts` block), `.env.example`, `db/**`, `src/proxy.ts`, `src/app/globals.css`, `src/app/layout.tsx`, `src/app/not-found.tsx`, `src/app/global-error.tsx`, `src/app/(auth)/**`, `src/app/setup/**`, `src/app/(app)/layout.tsx`, `src/app/(app)/not-found.tsx`, `src/app/(app)/error.tsx`, `src/app/(app)/_components/shell/**`, `src/components/ui/**`, `src/lib/db.ts`, `src/lib/auth.ts`, `src/lib/settings.ts`, `src/lib/validate.ts`, `src/lib/money.ts`, `src/lib/date.ts`, `src/lib/products.ts`, `src/lib/stock.ts`, `src/lib/pelanggan.ts`, `src/app/actions/auth.ts`, `src/app/actions/setup.ts`, `src/app/actions/products.ts`, `src/app/actions/stock.ts`, `src/app/actions/pelanggan.ts`

## Goal

Every other ticket starts from this one: the database exists and is reconciled, the app boots, guards itself, and has the visual system and the shared data layer the nine back-office screens and the register consume. Stories: 1, 2, 3, 4, 5, 6, 7, 9 (access/session), 97 (rupiah formatting), plus the data primitives behind 42â€“43, 47, 50â€“51, 53â€“57, 69, 92â€“96.

## Scope (in)

- **Dependencies:** `@neondatabase/serverless@^1.2.2` is already installed; **add nothing**. No zod, no component library, no icon package, no chart library, no test framework (`node --test` only). Record any exception in the ticket before adding.
- `src/app/globals.css`: the full `@theme` token set from design Â§2 (ink scale, primary + soft + ink, semantic + soft + ink, radii, type scale, elevation, layout constants, `--color-ring`, `--font-sans`/`--font-mono` wired to the existing `next/font` variables), plus `@layer base` with `color-scheme: light`, tabular numerals on `body`, the global `:focus-visible` ring (2px, offset 2px, `border-radius: inherit`), the reduced-motion zeroing rule, and removal of the existing `prefers-color-scheme: dark` block and the `Arial, Helvetica, sans-serif` body rule. Light theme only.
- `src/app/layout.tsx`: `lang="id"`, `bg-bg text-ink font-sans text-sm` on `<body>`, metadata title template `%s Â· <nama_toko>`.
- `db/schema.sql` verbatim from architecture Â§2 (12 tables + `v_stok_rekonsiliasi` + `tp_assert` + all constraints and indexes), `db/seed.sql` per architecture Â§2 (3 categories, ~40 produk, 8 pelanggan, ~30 days of sales 15â€“40/day, mixed metode incl. kasbons with partial payments, matching `keluar` movements, sale kas entries, 2 kulakan, 3 manual kas entries, 2 opname corrections, backdated `created_at` with `tanggal` derived, consistent `doc_counters`, one written-off and one active kasbon), `db/setup.mjs` (reads `.env.local`, runs `schema.sql`, then `seed.sql` only with `--seed`, and `--verify` runs the reconciliation assertions).
- `npm run db:setup`, `npm run db:seed`, `npm run test` (runs `node --test`; DB suites skip with an explicit message when `DATABASE_URL` is unset), `npm run db:verify`.
- `src/lib/`: `db.ts` (`sql`, `runBatch`, `readBatch`, `dbError`, `AppError`, SQLSTATE translation incl. `23505`/`23514`/`P0001`/`40001`, boot guard on `DATABASE_URL`/`AUTH_SECRET`), `auth.ts`, `settings.ts`, `validate.ts`, `money.ts`, `date.ts`, `products.ts`, `stock.ts`, `pelanggan.ts` â€” signatures exactly per architecture Â§1. The shared read functions (`listProducts`, `getProduct`, `searchProducts`, `listCategories`, `listMovements`, `listLowStock`, `reconciliation`, `nilaiStok`, `listPelanggan`) live here because three or more parallel tickets need them; that is this ticket's whole point.
- `src/app/actions/`: `auth.ts` (`login`, `logout`, `changePin`), `setup.ts` (`setupShop`), `products.ts` (`saveProduct`, `archiveProduct`, `saveCategory`, `deleteCategory`, `reorderCategories`), `stock.ts` (`adjustStock`, `createKulakan`), `pelanggan.ts` (`addCustomer`) â€” thin, `'use server'`, `requireSession()` first line (except `login`/`setupShop`), `ActionResult<T>`, `revalidatePath` targets per architecture Â§3.
- `src/proxy.ts`: optimistic HMAC verify of `tp_session`, redirect unauthenticated page requests to `/masuk?next=<path>`, redirect configured shops away from `/setup`. No DB work.
- `src/app/(app)/layout.tsx`: `await requireSession()`, shell = sidebar (216/56px, 9 items, `localStorage` key `tp.sidebar`, active/hover/badge per design Â§3.1), top bar (title/breadcrumb, date chip, kas chip, user menu with `Ubah PIN` and `Keluar`), `Lewati ke konten` skip link, `<main id="main">` gutter 20/24px, `maxDuration = 15`.
- `src/app/(auth)/masuk/page.tsx` + `src/app/setup/page.tsx`: card 360px per design Â§6.1, autofocus, `inputmode="numeric"`, Enter submits, `role="alert"` errors, throttle countdown in the button label, keypad on `pointer: coarse`, `/setup` calls `notFound()` once the settings row exists.
- `src/components/ui/`: all 24 components of design Â§7 with the listed states, plus `src/components/ui/icon.tsx` (single 24-symbol `Icon` with a `name` union, `stroke="currentColor"` 1.5, 14/16/20 sizes) and `src/components/ui/format.ts` re-exporting `formatRupiah`/`formatTanggal` from `lib/money`/`lib/date` if a client component needs them.
- Final `not-found.tsx` (root + `(app)`) and `error.tsx`/`global-error.tsx` boundaries with Indonesian copy and a retry.

## Scope (out)

- No page content for `/`, `/kasir`, `/produk`, `/stok`, `/transaksi`, `/kas`, `/kasbon`, `/laporan`, `/pengaturan` â€” those are tickets 02â€“10. Do **not** create `src/app/(app)/page.tsx`; ticket 02 owns it.
- No `src/lib/sales-*.ts`, `kas.ts`, `kasbon.ts`, `reports.ts`, `dashboard.ts` â€” owned by 03, 06, 07, 08, 09, 02.
- No `next.config.ts` change (`cacheComponents: true` and the Turbopack CSS loader are already wired), no middleware file other than `src/proxy.ts`, no `/api/*`.
- No Figma/FigCraft work: design already exists (`design.md`).

## Implementation notes

- Schema, seed, and every DDL statement: architecture Â§2 (copy the SQL, including `sales_total_check`, `sales_kembalian_check`, `sales_kasbon_pelanggan_check`, `stock_movements_void_once_idx`, `kasbons_sale_once_idx`, `kas_closures_tanggal_key`). Postgres 18; `gen_random_uuid()` built in; no extension.
- `runBatch`/`readBatch`: architecture Â§1 and Â§4 â€” `sql.transaction(...)` is the only transaction primitive; one retry on `40001`/`40P01`; `readOnly: true` for `readBatch`; never retry `23505`.
- Auth: `hashPin` scrypt `N=16384,r=8,p=1`, 16-byte salt, `scrypt$N$r$p$salt$hash`, `timingSafeEqual`; cookie `tp_session` = `base64url(payload).base64url(hmacSHA256)`, payload `{v:1,iat,exp,actor}`, `exp = iat + 12h`, `HttpOnly`, `SameSite=Lax`, `Secure` outside dev, `Path=/`; throttle 5 failures / 5 minutes per `x-forwarded-for` first hop in a module-scope `Map`.
- `login` order: `throttleCheck` â†’ `settings.getSettings` â†’ `verifyPin` â†’ `throttleFail`/`throttleClear` â†’ `startSession(settings.kasirNama || 'pemilik')` â†’ `redirect(next ?? '/')`. `changePin` verifies the current PIN **and** goes through the throttle.
- `requireSession()` redirects to `/masuk` (design Â§3.3 route name wins over architecture's `/login`; keep `/masuk` everywhere, including `proxy.ts` and `next=` building).
- `getSettings` is `cache()`-scoped per request; `setupShop` inserts with `INSERT â€¦ SELECT â€¦ WHERE NOT EXISTS (SELECT 1 FROM app_settings)`; `saveSettings` sets `updated_at = now()`.
- Register-side reads already available to later tickets: `searchProducts(q)` = `LIMIT 60`, `WHERE arsip = false AND (nama ILIKE $q OR sku ILIKE $q) ORDER BY nama`; `listProducts(f)` with `{ q?, kategoriId?, lowStock?, arsip?, limit, offset }` returning `{ rows, total }` and `count(*) over()`; `listMovements`, `listLowStock`, `reconciliation`, `nilaiStok` (`SUM(stok Ã— harga_modal)`, `SUM(stok Ã— harga_jual)` over non-archived, `::bigint` as string). Tickets 03, 04, 05 and 09 import these instead of writing their own SQL, so get the filter shape right on the first pass.
- `saveProduct` inserts with `stokAwal > 0` â†’ one `masuk` movement `ref_type='awal'` + cache, in the same batch; update path never touches `stok`. SKU normalized `trim().toUpperCase()`.
- `adjustStock` runs at `Serializable` (architecture Â§4.5) and writes no row when the delta is 0. `createKulakan` = architecture Â§4.4, exactly one kas `keluar`.
- Tokens: design Â§2 verbatim. `--text-*` tokens generate `text-*`, so do not also define plain font sizes.
- Components: design Â§7 prop sketches are the API. Keep them server-safe where possible; add `'use client'` only for `Modal`, `Toast`, `Tabs`, `DataTable` interactivity, `QtyStepper`, `Keypad`, `Sidebar`, `Toolbar` search. `Money` must render `-Rp 12.500` for negatives and use `success-ink`/`danger-ink` only.
- `Icon` set is capped at the 24 symbols listed in design Â§10 â€” anything else reuses one.
- Formatting helpers live only in `lib/money.ts` and `lib/date.ts`; every input and every table imports them (story 97). `formatRupiah` dot thousands, no decimals. `businessDate()` = `Intl.DateTimeFormat('en-CA', { timeZone: TZ })` on `new Date()`.

## Acceptance criteria

1. `npm run db:setup` twice in a row succeeds and leaves identical table/view/row counts (idempotent); a fresh branch reaches the same state.
2. `npm run db:setup -- --seed` populates the dataset and `npm run db:verify` exits 0: `v_stok_rekonsiliasi` returns zero rows, `SUM(qty_delta) = products.stok` for all products, `doc_counters` covers every seeded `no_struk`, and the seeded set includes today's business date with â‰¥15 `selesai` sales, a non-zero kas balance, â‰¥1 low-stock product, and â‰¥1 active kasbon â€” i.e. the exact data ticket 02 tags as "a populated dashboard".
3. Booting without `AUTH_SECRET` or `DATABASE_URL` fails loudly at import; `.env.example` lists both.
4. Visiting any `(app)` route unauthenticated redirects to `/masuk?next=<path>`; after login the redirect lands on `next`.
5. `/setup` renders while `app_settings` is empty, creates the shop with a 4â€“6 digit PIN, then returns 404 on every later visit; two concurrent submissions produce one row.
6. Wrong PIN shows `PIN salah. Sisa N percobaan.`; the 6th attempt within 5 minutes is refused with a live countdown and `429` semantics; the counter clears on success.
7. A logged-in reload keeps the session (12h absolute); `Keluar` deletes the cookie and returns to `/masuk`.
8. Sidebar and top bar render at 1024â€“1440 with no horizontal scroll, collapse persists in `localStorage['tp.sidebar']`, active row uses `primary-soft` + 2px left bar, and the kas chip links to `/kas`.
9. `Money`, `formatRupiah`, `parseRupiah`, `formatQty` produce `Rp 12.500` / `12500` / `3 pcs`; `formatTanggal` produces `14 Des 2026`.
10. Every UI primitive in design Â§7 exists and renders its documented states (spot-check by a scratch page deleted before handoff, or by the shell's own chrome).
11. `npm run build` and `npm run lint` pass; `npm run test` runs and the DB suites skip with an explicit message when `DATABASE_URL` is unset.

## Tests

- `npm run db:setup` twice; `npm run db:setup -- --seed`; `npm run db:verify`.
- `npm run build`, `npm run lint`.
- Manual: `/setup` â†’ `/masuk` â†’ `/` (expect the shell around a 404 until 02 lands) â†’ wrong PIN Ã—5 â†’ correct PIN â†’ reload â†’ `Ubah PIN` â†’ `Keluar`.
- `node --test` for `parseRupiah`/`formatRupiah` edge cases (`"12.500"`, `"Rp 12.500"`, `12500`, `""`, `"1e3"`) and `businessDate()` around the `Asia/Jakarta` boundary â€” these two may live in `tests/` written by ticket 11; if 11 has not landed, keep them as `node -e` checks in the ticket's own shell history, not as committed files.

## Notes for the implementer

- **This ticket is deliberately large and is the only blocker.** If you are tempted to add a page, stop: it belongs to 02â€“10.
- Next.js 16: `cookies()` and `headers()` are async â€” `await cookies()`. `params`/`searchParams` are Promises in pages and layouts. `redirect()` throws; never wrap it in `try/catch` that swallows.
- Server actions are reachable by direct POST: `requireSession()` on the first line is the enforcement, not the layout.
- Tailwind v4 is CSS-first: tokens only inside `@theme`; no `tailwind.config.js`; `--color-x` gives you `bg-x`/`text-x`/`border-x`. Do not define `text-[13px]` where `text-sm` exists.
- `cacheComponents: true` is on. Authenticated routes read the cookie, so they are dynamic already; `noStore()` is unnecessary (architecture Â§6). Never add `'use cache'` here.
- Tailwind 4 + Turbopack CSS loader are wired; importing `globals.css` from the root layout is enough.
- Vendor modules: never import `lib/db`, `lib/auth`, `lib/settings`, or any domain module from a `'use client'` file â€” they pull `node:crypto`/env and must fail the build, not leak.
- `node --test` on TypeScript needs Node â‰¥ 22.18 (type stripping on by default). If the local Node is older, the `test` script adds `--experimental-strip-types`; that is a flag, not a dependency.
- Money columns are `integer`; every `SUM` cast to `::bigint` and serialize as a string, parse once at the UI boundary. Do not add `numeric`.

---
## Amendment 2026-12-14 (authoritative — see architecture.md §9)

- Session cookie adds `maxAge: 43200`; setup form is nama toko + PIN + confirm, `setupShop({namaToko, pin})` (no kasirNama).
- `nilaiStok()` and `searchProducts()` ship from `src/lib/products.ts`.
- Member support: `pelanggan.arsip`, `sales.pelanggan_id`, `searchMembers`/`listMembers`/`getMember`/`updateCustomer`/`setCustomerArchived` in `src/lib/pelanggan.ts`; actions in `actions/pelanggan.ts`; `app_settings.struk_lebar` (`'58'|'80'`, default `'80'`).
- No `/pelanggan` route; `addCustomer` revalidates `/member`, `/kasir`, `/kasbon`.
