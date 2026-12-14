# Design: toko-pintar-pos

**Status:** ready-for-implementation
**Source:** `.scratch/toko-pintar-pos/spec.md` (100 stories), `.scratch/toko-pintar-pos/discovery.md`
**Stack (fixed):** Next.js 16.5.1 App Router · React 19.3 · TypeScript strict · Tailwind CSS v4 (CSS-first `@theme`) · Geist + Geist Mono · no component library · no state library.
**Scope of this doc:** visual language, tokens, IA, page inventory, flows, wireframes, component inventory, keyboard/interaction, a11y requirements. No implementation code, no schema, no tickets.
**Design file:** deferred by the parent session for this stage. The ASCII wireframes in §6 are the authoritative frame set for stage 7; token values in §2 are exact and implementable verbatim.

---

## 1. Design direction

**Compact editorial dashboard.** A warm-neutral ink scale (#F7F7F5 page, #FFFFFF surface, #1A1A17 text), a single indigo accent (#4338CA) reserved for primary actions and active state, and 1px hairlines (#E2E2DD) doing all the separation work. Radius 10px on panels, 6px on controls, 14px on sheets. No drop shadows except overlays and popovers — depth is borders, not blur. Base UI type is 13px/18px; 11px uppercase micro-labels carry table headers and stat labels; 28px is the largest number on any operational screen (pay-bar total, stat value, kasbon sisa). Every figure uses tabular numerals, declared once globally so no component can forget it.

Dense is the feature, not a compromise. Gutters 20px, section gaps 12px, table rows 34px, cards padded 16px, and nothing exceeds 24px of vertical breathing room inside a working region. The register is a three-region fixed skeleton — rail, 340px cart — that never reflows when the cart grows, so the tile under a finger stays put. Reference density targets: cashier view ≈12 interactive controls, back-office page ≈40 including table row actions. All copy is Bahasa Indonesia; identifiers, column keys and code stay English. Money renders `Rp 12.500` (dot thousands, no decimals), quantities as bare integers with `satuan`.

---

## 2. Design tokens

All tokens live in `src/app/globals.css` inside `@theme` (CSS-first Tailwind v4). A `--color-x` token generates `bg-x` / `text-x` / `border-x`; a `--radius-x` generates `rounded-x`; a `--text-x` generates `text-x`. Light theme only: set `color-scheme: light` on `:root` and delete the existing `prefers-color-scheme: dark` block. No dark mode in v1.

### 2.1 Ink / neutral scale

| Token | Hex | Utility | Used for |
| --- | --- | --- | --- |
| `--color-bg` | `#F7F7F5` | `bg-bg` | App canvas, register background |
| `--color-surface` | `#FFFFFF` | `bg-surface` | Panels, tables, inputs, cart, sheets |
| `--color-surface-2` | `#F1F1EE` | `bg-surface-2` | Table header, row hover, inset wells, chips |
| `--color-surface-3` | `#E9E9E5` | `bg-surface-3` | Pressed chip, skeleton base, disabled fill |
| `--color-border` | `#E2E2DD` | `border-border` | Every 1px hairline: panel edge, input, divider |
| `--color-border-subtle` | `#EDEDE9` | `border-border-subtle` | Table row separators |
| `--color-border-strong` | `#CFCFC8` | `border-border-strong` | Input hover, focused-within panel, segmented track edge |
| `--color-ink` | `#1A1A17` | `text-ink` | Body text, table cells, **all money digits** |
| `--color-ink-muted` | `#6B6B63` | `text-ink-muted` | Labels, secondary text, `Rp` prefix, hints — 5.4:1 on white |
| `--color-ink-subtle` | `#909088` | `text-ink-subtle` | Placeholder, disabled text, timestamps — decorative only, never money |
| `--color-ink-inverse` | `#FFFFFF` | `text-ink-inverse` | Text on primary/danger fills |

### 2.2 Accent (single)

| Token | Hex | Utility | Used for |
| --- | --- | --- | --- |
| `--color-primary` | `#4338CA` | `bg-primary` / `text-primary` | Primary button fill, active nav, links, focus ring, active tab underline. White text on it = 7.8:1 |
| `--color-primary-hover` | `#3730A3` | `bg-primary-hover` | Hover + pressed on primary |
| `--color-primary-soft` | `#EEEDFC` | `bg-primary-soft` | Active nav row, selected chip, tinted callout |
| `--color-primary-ink` | `#312E81` | `text-primary-ink` | Text on `primary-soft` (12.6:1) |

No second accent. Category chips do **not** get per-category hues; they use neutral + accent-selected, which keeps the grid calm and avoids a palette the shop cannot manage. Category **colour coding is expressed on the tile as a 2px left rail** in one of five neutral-warm tints derived from the product's category index (§6.3) — optional, off by default, disabled by a single flag if it reads noisy.

### 2.3 Semantic

| Token | Hex | Soft | Ink-on-soft | Meaning |
| --- | --- | --- | --- | --- |
| `--color-success` | `#15803D` | `--color-success-soft` `#E7F4EA` | `--color-success-ink` `#0F5C2C` | Lunas, stok aman, tersimpan |
| `--color-warning` | `#B45309` | `--color-warning-soft` `#FDF3E3` | `--color-warning-ink` `#7C3D06` | Stok ≤ minimum, selisih tutup buku |
| `--color-danger` | `#B42318` | `--color-danger-soft` `#FDECEA` | `--color-danger-ink` `#912018` | Void, hapuskan, stok habis, error field |
| `--color-info` | `#0E7490` | `--color-info-soft` `#E3F2F6` | `--color-info-ink` `#0B5566` | Netral informatif, kasbon aktif |

`danger-ink` (#912018, 8.7:1) and `success-ink` are the **only** tints allowed on money figures, so the ≥7:1 money rule survives negative amounts. Plain `--color-danger` is 6.6:1 — borders, icons, badges only, never a bare amount on white.

### 2.4 Radii

| Token | Value | Applied to |
| --- | --- | --- |
| `--radius-sm` | `6px` | Buttons, inputs, selects, chips, badges, steppers, icon buttons |
| `--radius-md` | `10px` | Cards, panels, modals' inner blocks, product tiles, toast |
| `--radius-lg` | `14px` | Sheets, modal container, receipt panel |
| `--radius-full` | `9999px` | Status pills, avatar, dot indicators, keypad keys (44px round) |

### 2.5 Spacing

Keep Tailwind's `--spacing: 0.25rem` (4px). The scale is a **usage rule**, not a redefinition: only these steps exist.

| Step | Utility | px | Use |
| --- | --- | --- | --- |
| 1 | `p-0.5`, `gap-0.5` | 2 | Badge inner, pill padding-y |
| 2 | `p-1`, `gap-1` | 4 | Icon↔label, tile inner gap |
| 3 | `p-1.5`, `gap-1.5` | 6 | Tile gap, chip gap, table cell y |
| 4 | `p-2`, `gap-2` | 8 | Control padding, table cell x, toolbar gap |
| 5 | `p-3`, `gap-3` | 12 | Card header, section gap, form field gap |
| 6 | `p-4`, `gap-4` | 16 | Card padding, panel padding |
| 7 | `p-5`, `gap-5` | 20 | Page gutter (≤1439px), stat card padding |
| 8 | `p-6`, `gap-6` | 24 | Page gutter (≥1440px), max gap allowed |
| 9 | `p-8`, `gap-8` | 32 | Auth card padding, empty-state block |

Anything above 32px is a bug inside the app shell. Auth screens may use a 96px top offset, nothing else.

### 2.6 Type scale

| Token | px | line-height | weight | Use |
| --- | --- | --- | --- | --- |
| `--text-2xs` | 11 | 14 | 500/600 | Uppercase micro-label: table `th`, stat label, badge, keyboard hint. `letter-spacing: 0.04em` |
| `--text-xs` | 12 | 16 | 400/500 | Tile nama, secondary meta, table dense cell, pagination |
| `--text-sm` | 13 | 18 | 400/500/600 | **Base UI.** Table cell, button md, nav item, form value, cart line |
| `--text-base` | 14 | 20 | 400/500 | Inputs, form labels, prose, modal body, empty-state hint |
| `--text-md` | 16 | 22 | 500/600 | Section title, card title, empty-state title |
| `--text-lg` | 20 | 26 | 600 | Page title (`h1`), modal title |
| `--text-xl` | 28 | 32 | 600 | Pay-bar total, stat value, kasbon sisa |
| `--text-2xl` | 34 | 40 | 600 | Login/setup title, dashboard hero omzet only |

Fonts: `--font-sans: var(--font-geist-sans)`, `--font-mono: var(--font-geist-mono)`. Mono at 12px is used **only** for `no_struk` and `sku`. Weights used: 400, 500, 600. No 700, no italics.

Global base declarations (one place, no per-component work):
- `font-variant-numeric: tabular-nums` + `font-feature-settings: "tnum" 1` on `body`, inherited everywhere.
- `-webkit-font-smoothing: antialiased`; `text-rendering: optimizeLegibility`.
- `letter-spacing: -0.006em` on `--text-2xl` and `--text-xl` only.

### 2.7 Elevation

| Token | Value | Use |
| --- | --- | --- |
| `--shadow-popover` | `0 4px 12px -2px rgb(26 26 23 / 0.10)` | Select menu, dropdown, tooltip, toast |
| `--shadow-overlay` | `0 8px 24px -4px rgb(26 26 23 / 0.12), 0 2px 6px -1px rgb(26 26 23 / 0.08)` | Modal, sheet, command palette |
| `--shadow-none` | `none` | Everything else — cards, buttons, tables, inputs |

### 2.8 Focus ring

`--color-ring: #4338CA` · ring width `2px` · offset `2px`. Implemented once as a global base rule: `:focus-visible { outline: 2px solid var(--color-ring); outline-offset: 2px; border-radius: inherit }`. Contrast on `surface` = 7.8:1, on `bg` = 7.3:1, on `primary-soft` = 6.4:1 — all above the 3:1 minimum. Never remove the outline; never replace it with `box-shadow` (it gets clipped by `overflow` panels).

### 2.9 Layout constants

| Token | Value | Note |
| --- | --- | --- |
| `--sidebar-w` | `216px` | Expanded back-office rail |
| `--rail-w` | `56px` | Collapsed icon rail |
| `--topbar-h` | `48px` | Back-office top bar |
| `--kasir-header-h` | `44px` | Register's own compact header |
| `--cart-w` | `340px` | Fixed at every supported width; never shrinks |
| `--row-h` | `34px` | Data-table row |
| `--thead-h` | `30px` | Sticky header row |
| `--control-h-sm` | `28px` | Icon buttons, pagination, chip |
| `--control-h-md` | `32px` | Default input/button |
| `--control-h-lg` | `40px` | Search, primary CTA, toolbar |
| `--touch-min` | `44px` | Every interactive element on `/kasir` |
| `--content-gutter` | `20px` (→24px at ≥1440px) | Page padding |
| `--tile-min-w` | `150px` | Product grid column floor |
| `--tile-min-h` | `56px` | Product tile |

Supported widths: 1024–1920. Below 1024 the app is not supported; `/kasir` renders a centered notice "Perbesar jendela ke minimal 1024px" instead of a broken grid. Above 1920 the shell stops growing (max 1920) and centers.

---

## 3. Navigation / IA

### 3.1 App shell (back office)

```
┌──────────┬──────────────────────────────────────────────────────────────┐
│          │ Dashboard              [14 Des 2026] [Rp 1.240.000] [Andi ▾]│ 48
│  Sidebar ├──────────────────────────────────────────────────────────────┤
│  216px   │                                                              │
│  or 56px │                     <main>  gutter 20/24px                   │
│          │                                                              │
└──────────┴──────────────────────────────────────────────────────────────┘
```

Sidebar items, in order, icon + 13px/18 label, row height 34px, gap 2px, icon 16px:

| # | Label | Route | Icon (inline SVG) | Badge slot |
| --- | --- | --- | --- | --- |
| 1 | Dashboard | `/` | `layout-dashboard` | — |
| 2 | Kasir | `/kasir` | `shopping-cart` | — (leaves the shell) |
| 3 | Transaksi | `/transaksi` | `receipt` | today's count |
| 4 | Produk | `/produk` | `package` | — |
| 5 | Stok | `/stok` | `boxes` | count below minimum (warning dot) |
| 6 | Kas | `/kas` | `wallet` | — |
| 7 | Kasbon | `/kasbon` | `hand-coins` | aktif count |
| 8 | Laporan | `/laporan` | `chart-bar` | — |
| 9 | Pengaturan | `/pengaturan` | `settings` | — |

Rules:
- Active item: `bg-primary-soft`, text `primary-ink`, weight 500, 2px `primary` left bar inset at 0, radius 6.
- Hover: `bg-surface-2`, no colour change.
- Sidebar header 56px: shop name 13px/600 (2-line clamp) + optional "Toko" micro-label; collapsed shows only a 28px monogram square (first letter, `primary-soft` bg).
- Sidebar footer 40px: collapse toggle (`panel-left` icon) + `v1.0` in 11px `ink-subtle` when expanded.
- Collapse state: persisted in `localStorage` key `tp.sidebar`. Default expanded at ≥1280px, collapsed at 1024–1279px, respecting an explicit user choice once made.
- Collapsed rail: 56px, 40px hit target centered, no labels, tooltip on hover/focus with the label (200ms delay, `shadow-popover`, 11px).
- Below the 9 items: nothing. No secondary grouping, no "Bantuan".

Top bar (48px, `bg-surface`, `border-b border-border`), left → right:
1. **Title/breadcrumb** 13px/500 — `Transaksi` on a list route; `Transaksi / INV-20261214-0007` on a detail route; the last crumb is `ink-muted`.
2. `flex-1` spacer.
3. **Date chip** — `calendar` icon 14px + `Hari ini · 14 Des 2026`, 28px, `bg-surface-2`, radius 6. Static label (business date from `zona_waktu`); on `/laporan` and `/kas` it becomes the range picker trigger.
4. **Kas chip** — `wallet` icon + `Rp 1.240.000`, 28px, `bg-surface-2`, tabular. Links to `/kas`. Colour flips to `danger-ink` only when negative.
5. **User menu** — 28px round monogram + `Andi` 13px + `chevron-down`. Menu (`shadow-popover`, 160px): `Nama kasir` (read-only), `Ubah PIN` → `/pengaturan?tab=akun`, separator, `Keluar` (POST to the logout action, no confirm — it is cheap to undo by logging in).

No breadcrumb on `/`. No global search in v1 (search lives per page). No notification bell.

### 3.2 Register layout

`/kasir` bypasses the shell entirely: no sidebar, no top bar. Full-bleed `h-dvh` grid `minmax(0,1fr) 340px`, header 44px spanning both columns. Rationale: the register is a different job (story 40), and a 216px rail costs a whole product-tile column at 1024px.

Register header (44px, `bg-surface`, `border-b`): shop name 13px/600 · `Kasir: Andi` 12px `ink-muted` · spacer · date 12px · `Kas` balance 12px tabular · `Keluar` ghost icon-button 28px. Exactly 5 controls.

Back navigation: none. Exiting the register is `Keluar` (logout) or the browser back button. A "kembali ke dashboard" link would compete with the queue workflow; the register is the destination, not a sub-page.

### 3.3 Route map

```
/                        Dashboard                 (app shell)
/kasir                   Register                  (full-bleed)
/transaksi               Transaksi list            (app shell)
/transaksi/[id]          Transaksi detail          (app shell)
/struk/[id]              Struk print               (print layout, 80mm)
/produk                  Produk list               (app shell)
/produk/[id]             Produk detail + pergerakan (app shell)
/stok                    Stok overview             (app shell)
/stok/kulakan            Kulakan form              (app shell, 880px)
/stok/opname             Opname form               (app shell, 880px)
/kas                     Kas book + close          (app shell)
/kasbon                  Kasbon + Pelanggan tabs   (app shell)
/kasbon/[id]             Kasbon detail             (app shell)
/laporan                 Laporan                   (app shell)
/pengaturan              Pengaturan (4 tabs)       (app shell)
/masuk                   Login                      (auth layout)
/setup                   First-run setup           (auth layout)
```

Route groups: `(app)` = shell, `(kasir)` = full-bleed register, `(print)` = struk, `(auth)` = masuk/setup. Pelanggan has **no own route**: the Kasbon page's second tab is the directory, and a row action filters by customer. One fewer route, same capability (story 84).

### 3.4 Role reality (permission markers)

The spec has one PIN, one actor (`pemilik`), no roles (spec Comments: "One PIN = one operator label"). Therefore **no screen may render a disabled-by-permission affordance**, because nothing can enforce it. Stories phrased "as a pemilik" describe intent, not a gate. Where a story says "as a pemilik" and the action is financially destructive, the design substitutes a **confirmation cost** instead of a permission check:

| Action | Story | Substitute for permission |
| --- | --- | --- |
| Void transaksi | 62–66 | Reason required (≥8 chars) + typed confirmation of `no_struk` |
| Hapuskan kasbon | 82 | Reason required + typed confirmation of `sisa` amount |
| Tutup buku | 72–73 | One per date; irreversible; shows selisih before confirming |
| Ubah PIN | 8 | Requires current PIN + confirmation field |
| Edit produk price | 45–46 | No confirm; frozen at sale time, so history is safe |

Marked `intent` in §4, not `gated`. This is the honest reading of the spec and is handed to `/architecture` as a security-boundary note rather than silently drawn as fake RBAC.

---

## 4. Page inventory

State legend: **L** loading (skeleton), **E** empty, **X** error, **S** success. `intent` = owner-intent action protected by confirmation cost, not a role. All list routes use server-side pagination at 50 rows.

| # | Route | Purpose | Actor | Stories | States |
| --- | --- | --- | --- | --- | --- |
| 1 | `/masuk` | PIN login; throttled attempts | kasir, pemilik | 3, 4, 5, 6, 7, 9 | L (none — renders instantly), X (wrong PIN, throttled 429), S (redirect to `next` or `/`) |
| 2 | `/setup` | First-run: nama toko + PIN + confirm. 404 once configured | pemilik | 1, 2 | E (n/a), X (PIN mismatch, weak PIN, already configured → 404), S (redirect `/masuk`) |
| 3 | `/` | Today's omzet, trx count, laba, kas, low stok, kasbon, 7-day sparkline, recent sales | pemilik | 10–16, 74, 97 | L (stat + chart skeleton), E (no sale today → zeros + "Belum ada transaksi hari ini"), X (query failed → panel retry), S |
| 4 | `/kasir` | Compose and post a sale; print struk | kasir | 17–40, 97–100 | L (grid skeleton, never blocks input), E (no Produk → "Belum ada produk, tambahkan di Produk"; search no match → "Tidak ada produk cocok"), X (stok habis per tile, checkout failure inline, offline retry), S (receipt panel) |
| 5 | `/transaksi` | Filterable sale list | pemilik | 58, 59, 91, 99 | L (8 skeleton rows), E (range kosong → "Tidak ada transaksi pada rentang ini"), X (retry), S |
| 6 | `/transaksi/[id]` | Sale detail, frozen HPP, kas link, reprint, void `intent` | pemilik | 60–66 | L (detail skeleton), E (404 → "Transaksi tidak ditemukan"), X (void rejected: already void / kasbon has payments), S (void applied → banner + status pill) |
| 7 | `/struk/[id]` | 80mm receipt for print | kasir, pemilik | 37, 38, 61 | L (blocking — nothing prints before data), E (404), X (not found / voided → watermark `VOID`), S (auto `print()` only when `?auto=1`) |
| 8 | `/produk` | Dense product table, create, archive | pemilik | 41, 44, 47, 48, 49, 57, 99 | L (8 rows), E ("Belum ada produk" + CTA), X (duplicate SKU inline, archive blocked by history? never), S |
| 9 | `/produk/[id]` | Edit produk + pergerakan stok ledger | pemilik | 42, 43, 45, 46, 47, 50 | L (form + 6 rows), E (no movement → "Belum ada pergerakan"), X (SKU dup, invalid price), S |
| 10 | `/stok` | Low-stock queue, recent movements, entry to Kulakan/Opname | pemilik | 12, 49, 50 | L (two table skeletons), E ("Semua stok di atas minimum"), X (retry), S |
| 11 | `/stok/kulakan` | Multi-line stock-in + one kas keluar | pemilik | 53–56 | L (n/a — form), E (no lines → "Tambahkan produk"), X (qty ≤ 0, harga_modal < 0, produk arsip, partial submit), S (toast + redirect `/stok`) |
| 12 | `/stok/opname` | Counted qty → `koreksi` with reason | pemilik | 51, 52 | L (product rows), E (no Produk), X (reason required, qty < 0), S ("3 penyesuaian disimpan") |
| 13 | `/kas` | Cash book + running balance + daily close `intent` | pemilik | 67–74 | L (table), E ("Belum ada mutasi kas"), X (close rejected: already closed), S (close saved → banner with selisih) |
| 14 | `/kasbon` | Outstanding per pelanggan; Pelanggan directory tab | pemilik | 75–78, 82, 84 | L (table), E ("Tidak ada kasbon aktif" / "Belum ada pelanggan"), X (write-off without reason), S |
| 15 | `/kasbon/[id]` | Kasbon detail, payment history, bayar, hapuskan `intent` | pemilik | 79–83 | L (skeleton), E (no payment yet → "Belum ada pembayaran"), X (bayar > sisa, already lunas), S (pill flips `lunas`) |
| 16 | `/laporan` | Omzet/HPP/laba, per-day, top produk, metode, stok value, kas | pemilik | 85–91, 74 | L (KPI + table skeleton), E (empty range → zeroed KPIs + "Tidak ada penjualan"), X (retry per section), S |
| 17 | `/pengaturan` | Toko, Struk & Pajak, Stok, Akun (PIN) | pemilik | 8, 92–96 | L (form skeleton), X (validation, current PIN wrong), S (toast "Pengaturan disimpan") |

Every route except `/masuk` and `/setup` redirects to `/masuk?next=<path>` when unauthenticated (story 9). Every route except `/setup` 404s `/setup` once configured (story 2).

---

## 5. User flows

Mermaid `flowchart`. Every terminal node names the state the implementation must be able to render.

### 5.1 First-run setup + login

```mermaid
flowchart TD
  A["Request any route"] --> B{"app_settings row exists?"}
  B -->|"Tidak"| S0["Redirect /setup"]
  B -->|"Ya"| G1{"Route is /setup?"}
  G1 -->|"Ya"| G2["404"]
  G1 -->|"Tidak"| C1{"tp_session cookie valid?"}

  S0 --> S1["Form: nama_toko, PIN 4-6 digit, konfirmasi"]
  S1 --> S2{"Valid?"}
  S2 -->|"Tidak"| S3["Inline: PIN tidak cocok / minimal 4 digit"] --> S1
  S2 -->|"Ya"| S4["scrypt hash + insert app_settings"] --> S5["Redirect /masuk"] --> L1

  C1 -->|"Tidak"| L1["/masuk: PIN pad, field autofokus"]
  C1 -->|"Ya"| D1["Render requested route"]
  L1 --> L2{"Enter ditekan?"}
  L2 -->|"Ya"| L3{"5 kegagalan / 5 menit?"}
  L3 -->|"Ya"| L4["429 + 'Coba lagi dalam N menit'"] --> L1
  L3 -->|"Tidak"| L5{"PIN cocok?"}
  L5 -->|"Tidak"| L6["Kosongkan field, 'PIN salah. Sisa N percobaan'"] --> L1
  L5 -->|"Ya"| L7["Set cookie HMAC 12 jam"] --> L8["Redirect next atau /"]
```

Login is a single centered card (360×~300px) on `bg`, no shop-name branding beyond `nama_toko`, no "forgot PIN" (the only recovery is to change it while logged in — story 8, and `/setup` is closed).

### 5.2 Sale → paid receipt (with discount, insufficient stock, kasbon)

```mermaid
flowchart TD
  K0["/kasir loads"] --> K1["Search autofokus, grid tampil"]
  K1 --> K2{"Input: scan / SKU / nama / tap tile"}
  K2 -->|"Tidak cocok"| K3["'Tidak ada produk cocok' di grid"] --> K2
  K2 -->|"Cocok >1"| K4["Grid terfilter, panah pindah, Enter tambah teratas"] --> K5
  K2 -->|"Cocok 1 / tap tile"| K5{"stok > 0 atau izinkan_stok_minus?"}
  K5 -->|"Tidak"| K6["Toast danger 'Stok habis' + tile aria-disabled"] --> K2
  K5 -->|"Ya"| K7["Tambah / naikkan qty di baris yang sama"] --> K8["Total, item count, subtotal update"]

  K8 --> K9{"F4 diskon?"}
  K9 -->|"Ya"| K10["Modal diskon: Nominal | Persen"]
  K10 --> K11{"diskon <= subtotal?"}
  K11 -->|"Tidak"| K12["'Diskon melebihi subtotal Rp X' + tombol disabled"] --> K10
  K11 -->|"Ya"| K13["Terapkan, total dihitung ulang"] --> K14
  K9 -->|"Tidak"| K14{"F2 Bayar?"}
  K14 -->|"Tidak"| K2
  K14 -->|"Ya"| K15["Sheet pembayaran: idempotency_key dibuat sekali"]

  K15 --> K16{"Metode?"}
  K16 -->|"Tunai"| K17["Chip tender + input numerik, kembalian live"]
  K17 --> K18{"dibayar >= total?"}
  K18 -->|"Tidak"| K19["'Diterima kurang Rp X', Enter diblokir"] --> K17
  K18 -->|"Ya"| K20["Enter / Simpan"]
  K16 -->|"QRIS / Transfer / Debit"| K21["Hanya nominal = total, tanpa kembalian"] --> K20
  K16 -->|"Kasbon"| K22["Pilih/buat Pelanggan + DP opsional"]
  K22 --> K23{"Pelanggan terisi?"}
  K23 -->|"Tidak"| K24["'Kasbon wajib punya pelanggan'"] --> K22
  K23 -->|"Ya"| K20

  K20 --> K25["Server action checkout (satu transaksi)"]
  K25 -->|"Gagal: stok berubah"| K26["Inline per baris 'Sisa stok 2' + toast, keranjang utuh"] --> K15
  K25 -->|"Gagal: jaringan"| K27["'Koneksi gagal. Coba lagi' + Retry, key sama"] --> K15
  K25 -->|"Sukses"| K28["Keranjang kosong, panel struk, fokus balik ke search"]
  K28 --> K29{"Cetak?"}
  K29 -->|"Ya"| K30["/struk/[id]?auto=1 → window.print()"]
  K29 -->|"Tidak"| K31{"F8 transaksi baru?"}
  K30 --> K31
  K31 -->|"Ya"| K1
```

Non-negotiable: the idempotency key is created **once**, when the sheet opens, and reused on every retry — that is what makes story 32 true. The cart is never cleared before `{ ok: true }` (story 100).

### 5.3 Void a transaksi

```mermaid
flowchart TD
  V0["/transaksi/[id]"] --> V1{"status?"}
  V1 -->|"void"| V2["Read-only: pill VOID, alasan, waktu, tombol mati"]
  V1 -->|"selesai"| V3["Tombol 'Void transaksi' (danger, outline)"]
  V3 --> V4["Dialog: alasan (textarea, min 8 karakter) + ketik no_struk"]
  V4 --> V5{"Alasan >= 8 dan no_struk cocok?"}
  V5 -->|"Tidak"| V6["Tombol disabled + alasan inline"] --> V4
  V5 -->|"Ya"| V7["Server: cek kasbon terkait"]
  V7 -->|"Kasbon punya pembayaran"| V8["Error: 'Kasbon sudah dibayar. Hapuskan kasbon dulu.' + tautan"]
  V7 -->|"Kasbon belum dibayar"| V9["Kasbon ikut di-void"]
  V7 -->|"Tanpa kasbon"| V10["Lanjut"]
  V9 --> V10
  V10 --> V11["Satu transaksi: movement masuk per baris, kas keluar = dibayar, status void"]
  V11 -->|"Gagal"| V12["Dialog tetap terbuka, pesan error, state utuh"]
  V11 -->|"Sukses"| V13["Banner 'Transaksi di-void', pill VOID, kas & stok tertaut berubah"]
  V13 --> V14["Toast dengan tautan 'Lihat kas' dan 'Lihat stok'"]
```

### 5.4 Kulakan

```mermaid
flowchart TD
  U0["/stok/kulakan"] --> U1["Cari produk → tambah baris"]
  U1 --> U2{"Baris sudah ada?"}
  U2 -->|"Ya"| U3["Naikkan qty baris itu"] --> U5
  U2 -->|"Tidak"| U4["Baris baru: produk, qty 1, harga modal = produk.harga_modal"] --> U5
  U5 --> U6{"Ubah qty / harga modal per baris?"}
  U6 -->|"Qty <= 0"| U7["Inline 'Qty minimal 1'"] --> U5
  U6 -->|"Harga < 0"| U8["Inline 'Harga tidak valid'"] --> U5
  U6 -->|"OK"| U9["Total kulakan = Σ qty × harga modal (footer sticky)"]
  U9 --> U10{"Simpan?"}
  U10 -->|"Tidak"| U1
  U10 -->|"Ya"| U11["Dialog konfirmasi: total + 'Kas keluar Rp X'"]
  U11 -->|"Batal"| U9
  U11 -->|"Ya"| U12["Satu transaksi: movement masuk per baris, harga_modal diperbarui, 1 kas keluar"]
  U12 -->|"Gagal"| U13["Form utuh, error di footer"] --> U9
  U12 -->|"Sukses"| U14["Toast 'Kulakan tersimpan' → /stok"]
```

### 5.5 Opname

```mermaid
flowchart TD
  O0["/stok/opname"] --> O1["Pilih kategori atau cari produk"]
  O1 --> O2["Daftar produk: stok sistem | input hasil hitung | selisih"]
  O2 --> O3{"hasil hitung diisi?"}
  O3 -->|"Tidak"| O4["Selisih '—', baris diabaikan"] --> O2
  O3 -->|"Ya"| O5["Selisih = hitung − sistem, live"]
  O5 --> O6{"Selisih 0?"}
  O6 -->|"Ya"| O7["Baris ditandai 'cocok', tidak menulis movement"] --> O2
  O6 -->|"Tidak"| O8["Baris ditandai +N / −N (warning/danger)"] --> O2
  O2 --> O9["Alasan wajib (min 8 karakter)"]
  O9 --> O10{"Ada baris berselisih dan alasan terisi?"}
  O10 -->|"Tidak"| O11["Footer: 'Isi minimal satu selisih dan alasan'"] --> O2
  O10 -->|"Ya"| O12["Simpan → satu koreksi per produk berselisih"]
  O12 -->|"Gagal"| O13["Error footer, input utuh"] --> O2
  O12 -->|"Sukses"| O14["Toast 'N penyesuaian disimpan' → /stok"]
```

### 5.6 Kasbon payment + write-off

```mermaid
flowchart TD
  P0["/kasbon"] --> P1{"Tab"}
  P1 -->|"Kasbon"| P2["Daftar per pelanggan, terlama dulu, sisa + umur hari"]
  P1 -->|"Pelanggan"| P3["Direktori: nama, telepon, total outstanding"]
  P2 --> P4["Baris → /kasbon/[id]"]
  P3 --> P4
  P4 --> P5{"status"}
  P5 -->|"lunas"| P6["Read-only, riwayat pembayaran"]
  P5 -->|"dihapuskan"| P7["Read-only + alasan hapuskan"]
  P5 -->|"aktif"| P8["Panel bayar: nominal, tanggal"]
  P8 --> P9{"0 < nominal <= sisa?"}
  P9 -->|"Tidak"| P10["'Nominal melebihi sisa Rp X' / 'minimal Rp 1'"] --> P8
  P9 -->|"Ya"| P11["Simpan → 1 kas masuk + sisa berkurang"]
  P11 -->|"Gagal"| P12["Panel terbuka, error, state utuh"] --> P8
  P11 -->|"Sukses"| P13{"sisa = 0?"}
  P13 -->|"Ya"| P14["status lunas, pill hijau, keluar dari daftar aktif"]
  P13 -->|"Tidak"| P15["Riwayat bertambah, sisa baru"]
  P8 --> P16{"Hapuskan?"}
  P16 -->|"Ya"| P17["Dialog: alasan + konfirmasi nominal sisa"]
  P17 -->|"Batal"| P8
  P17 -->|"Ya"| P18["status dihapuskan — tanpa kas masuk"]
```

### 5.7 Daily close

```mermaid
flowchart TD
  C0["/kas"] --> C1["Saldo berjalan per baris + kartu saldo kanan"]
  C1 --> C2{"Sudah tutup buku hari ini?"}
  C2 -->|"Ya"| C3["Kartu: 'Sudah ditutup', selisih, catatan — tombol mati"]
  C2 -->|"Tidak"| C4["Tombol 'Tutup buku'"]
  C4 --> C5["Dialog: saldo tercatat (read-only), input saldo fisik"]
  C5 --> C6{"saldo fisik diisi?"}
  C6 -->|"Tidak"| C7["Selisih '—', simpan disabled"] --> C5
  C6 -->|"Ya"| C8["Selisih live = fisik − tercatat"]
  C8 --> C9{"Selisih != 0?"}
  C9 -->|"Ya"| C10["Catatan wajib (min 8 karakter), selisih merah/hijau"] --> C11
  C9 -->|"Tidak"| C11{"Simpan?"}
  C11 -->|"Tidak"| C5
  C11 -->|"Ya"| C12["INSERT kas_closures (UNIQUE tanggal)"]
  C12 -->|"Sudah ada"| C13["'Buku hari ini sudah ditutup'"] --> C3
  C12 -->|"Sukses"| C14["Kartu berganti ke state tertutup + toast"]
```

---

## 6. Wireframes

All widths in px. `▒` = skeleton, `⚠` = warning tone, `●` = active state. Every page's `h1` is 20px/600 and lives in the page header (56px tall: title left, primary action right).

### 6.1 `/masuk`, `/setup` — auth layout

No shell. Canvas `bg`, one card 360px wide, radius 14, `surface`, 1px border, no shadow, centered, top offset 12vh.

```
┌──────────────────────────────────────────────────────────────────┐
│                                                                  │
│              ┌────────────────────────────────┐                  │
│              │ Toko Sumber Rejeki        13/600│  360px           │
│              │ MASUK                           │  11 uppercase    │
│              │                                 │                  │
│              │ PIN                             │  14/500 label    │
│              │ ┌─────────────────────────────┐ │                  │
│              │ │ ● ● ● ● ●              👁   │ │  40px, radius 6  │
│              │ └─────────────────────────────┘ │  autofokus       │
│              │ PIN salah. Sisa 4 percobaan.    │  12 danger       │
│              │                                 │  role=alert      │
│              │ ┌─────────────────────────────┐ │                  │
│              │ │          Masuk              │ │  40px primary    │
│              │ └─────────────────────────────┘ │                  │
│              └────────────────────────────────┘                  │
│                    Satu toko per instalasi       11 ink-subtle    │
└──────────────────────────────────────────────────────────────────┘
```

- PIN is a real `<input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="current-password" autofocus>` — not six boxes (fewer parts, native paste/OS keyboard). 40px tall, 18px letter-spacing 0.4em for the dots.
- Optional `Keypad` (44px keys) below the field on touch (`pointer: coarse`) only. Keyboard users get Enter.
- Throttle message is `role="alert"`, disables submit for the remainder and shows a live countdown in the button label (`Tunggu 4:12`).
- `/setup` is the same card: `Nama toko` (14px label + 40px input), `PIN` 4–6, `Ulangi PIN`, CTA `Simpan & mulai`. Below: a 12px note "PIN dipakai semua orang di toko ini. Bisa diubah nanti di Pengaturan." No email, no password.

### 6.2 `/` — Dashboard

```
┌ Top bar 48 ──────────────────────────────────────────────────────────────┐
│ Dashboard                        [14 Des 2026] [Rp 1.240.000] [Andi ▾]   │
├──────────────────────────────────────────────────────────────────────────┤
│ Omzet hari ini   Transaksi  Laba hari ini  Kas di toko  Kasbon aktif      │  h1 row
│ 34px            28px        28px           28px         28px             │  56
│ Rp 2.480.000    37          Rp 612.000     Rp 1.240.000 Rp 385.000       │
│ +12% vs kemarin  ·          20,6% margin   4 masuk      9 pelanggan      │  11 label
├───────────────────────────────────────────────┬──────────────────────────┤
│ Omzet 7 hari                                  │ Stok di bawah minimum    │
│ ┌───────────────────────────────────────────┐ │ 3 produk            →    │  32 hdr
│ │      ╭─╮      ╭──╮                        │ │ ──────────────────────── │
│ │  ╭───╯ ╰──╮╭──╯  ╰─╮   ╭──╮               │ │ Indomie Goreng  24/40    │  34 row
│ │ ─╯        ╰╯       ╰───╯  ╰──             │ │ Aqua 600ml       3/12 ⚠  │
│ │ Sen Sel Rab Kam Jum Sab Min               │ │ Teh Pucuk        8/10 ⚠  │
│ │ max Rp 512.000 · rata Rp 341.000          │ │ [ Kulakan ]  [ Opname ]  │  32 btn
│ └───────────────────────────────────────────┘ │                          │
│                                               ├──────────────────────────┤
│ Transaksi terakhir                     →      │ Kasbon aktif             │
│ ┌───────────────────────────────────────────┐ │ ──────────────────────── │
│ │ 14:32 INV-…-0037 3 item Rp 27.500 Tunai   │ │ Bu Siti      Rp 120.000  │
│ │ 14:18 INV-…-0036 1 item Rp  3.500 QRIS    │ │ Pak Budi     Rp  85.000  │
│ │ 13:55 INV-…-0035 6 item Rp 92.000 Tunai   │ │ Warung Ani   Rp 180.000  │
│ └───────────────────────────────────────────┘ │ Lihat semua →  9 aktif   │
└───────────────────────────────────────────────┴──────────────────────────┘
   minmax(0,1fr)                                   360px
```

- Stat row: 5 `StatCard` in a `grid-cols-5 gap-3`, each 1px border, radius 10, padding 16, no fill difference from canvas except `surface`. Label 11px uppercase `ink-muted`, value 28px/600 tabular; the first card (omzet) uses 34px as the page's only hero figure.
- Sparkline 28px tall chart area 96px; `Sparkline` renders polyline + last-point dot; x labels 11px; the two 11px summary figures sit under it.
- Recent sales rows are links; the row action cluster (`Detail`, `Cetak`) appears on hover only, 28px icon buttons — at 1024 it stays always-visible (no hover on touch).
- Low-stock panel row: `nama` 13px, right `stok/minimum` tabular, `⚠` when `stok <= stok_minimum`. Buttons are `lg` 40px? No — 32px outline, side by side.
- All numbers reconcile with `/kas` and `/laporan` from one derived-balance module (story 74); the dashboard never computes its own kas figure.

### 6.3 `/kasir` — Register (full-bleed)

Grid `h-dvh grid-rows-[44px_minmax(0,1fr)] grid-cols-[minmax(0,1fr)_340px]`. **Nothing reflows** on cart growth: the left column scrolls inside its own box, the cart body scrolls with `min-h-0`, the pay bar is sticky and never moves.

```
┌────────────────────────────────────────────────────────────────────────────────┐ 44
│ Toko Sumber Rejeki · Kasir Andi          14 Des 2026   Kas Rp 1.240.000  [⎋]  │
├──────────────────────────────────────────────┬─────────────────────────────────┤
│ ┌────┐┌────────┐┌───────┐┌────────┐┌──────┐ │ 3 item                [Kosongkan]│ 36
│ │Semua││Minuman ││Rokok  ││Sembako ││Snack │ │                                 │
│ └────┘└────────┘└───────┘└────────┘└──────┘ │ ─────────────────────────────── │
│  chips 28px, radius 6, scroll-x, 6px gap     │ Indomie Goreng          Rp 7.000│ 13/600
│ ┌──────────────────────────────────────────┐ │ Rp 3.500 × 2      [−] [2] [+]   │ 13 muted
│ │ ⌕  Cari nama, SKU, atau scan   [  /  ]   │ │                                 │
│ └──────────────────────────────────────────┘ │ Aqua 600ml              Rp 3.000│
│  40px, autofokus, radius 6                   │ Rp 3.000 × 1      [−] [1] [+]   │
│ ┌───────────┬───────────┬───────────┬───────┐│ ─────────────────────────────── │
│ │ Indomie   │ Aqua 600  │ Teh Pucuk │ Es Teh││ Subtotal             Rp 10.000 │ 13
│ │ Rp 3.500  │ Rp 3.000  │ Rp 4.000  │ Rp2.00││ Diskon  [ Rp 0 ]  F4           │ 13
│ │ stok 24   │ stok 3  ⚠ │ stok 41   │ 0  ✕ ││ ─────────────────────────────── │
│ ├───────────┼───────────┼───────────┼───────┤│ TOTAL                Rp 10.000 │ 28/600
│ │ Kopi      │ Gula 1kg  │ Minyak 2L │ …     ││ ┌─────────────────────────────┐│
│ │ Rp 2.000  │ Rp 14.000 │ Rp 35.000 │       ││ │ F2   Bayar  Rp 10.000       ││ 56
│ │ stok 12   │ stok 6    │ stok 2  ⚠ │       ││ └─────────────────────────────┘│
│ └───────────┴───────────┴───────────┴───────┘│                                 │
│  repeat(auto-fill, minmax(150px,1fr))        │                                 │
│  gap 6px, tile min-h 56px                    │  ← body min-h-0 overflow-y-auto │
└──────────────────────────────────────────────┴─────────────────────────────────┘
                   minmax(0,1fr)                          340px fixed
```

**Product tile** (`ProductTile`, `min-h-[56px]`, radius 10, `surface`, 1px border, padding 8/10, text left aligned):
```
┌────────────────────────┐
│ Indomie Goreng         │  12px/14, 2-line clamp, ink
│ Rp 3.500        stok 24│  harga 13px/600 tabular  ·  badge 11px
└────────────────────────┘
```
- `:hover` → `border-border-strong`; `:active` → `bg-surface-2` (a real press, 0ms delay); `:focus-visible` → ring.
- Stok badge: `stok ≤ stok_minimum` → `warning` bg/`warning-ink`; `stok = 0` → `danger` soft + tile `opacity-60`, `aria-disabled="true"`, click shows toast `Stok Indomie Goreng habis.` Keyboard `Enter` on a disabled tile is a no-op with the same toast.
- Category tint rail: 2px `inset-y-0 left-0` bar in one of 5 warm tints (`#C2410C`, `#0F766E`, `#7C3AED`, `#B45309`, `#0369A1` at 55% opacity) assigned by `kategori.urutan % 5`. Off by default behind a single constant.
- Grid: `repeat(auto-fill, minmax(150px, 1fr))`, `gap-1.5`, `grid-auto-rows: minmax(56px, auto)`, scrolls in its own `min-h-0 overflow-y-auto` box, `padding-right: 2px` so the ring is not clipped. Column counts: 5 at 1280, 6 at 1536, 4 at 1024.

**Search behaviour** (one mechanism, no separate result list):
- `autofocus` on mount and after every completed sale (story 17, 39).
- Typing filters the grid live (nama `ilike` + SKU prefix, client-side over the preloaded grid payload at ≤800 rows).
- `Enter` adds the top match and clears the field; if the field exactly equals a SKU, that product wins regardless of order (scanner = keyboard, story 19).
- `ArrowDown/ArrowUp` move a roving focus across visible tiles; `Enter` adds the focused tile. No focus leaves the input until an arrow is pressed, so scanners never lose the caret.
- No match: grid area shows `Tidak ada produk cocok untuk "xyz"` (14px, `ink-muted`) + `+ Tambah produk` link to `/produk?new=1`.
- Escape clears the query and returns focus to input.

**Cart column** (340px, `surface`, `border-l`, three stacked regions):
- Header 36px: `3 item` 12px/600 + `Kosongkan` ghost 28px (confirmation only when ≥5 lines: "Kosongkan 7 item?" — cheap actions stay cheap).
- Body: `flex-1 min-h-0 overflow-y-auto`, gap 0, each line 56px, `border-b border-border-subtle`, `padding 8px 12px`.
  - Line row 1: nama 13px/600 truncate; right subtotal 13px/600 tabular.
  - Line row 2: `Rp 3.500 × 2` 12px `ink-muted`; right `QtyStepper` 24px tall: `[−] [2] [+]`, buttons 24×24, value 28px wide centered tabular.
  - `−` at qty 1 becomes a `trash` icon and removes the line immediately (story 22 — recoverable by re-adding; no dialog).
- Footer (above pay bar): `Subtotal` row, `Diskon` row (`[ Rp 0 ]` button 28px, dashed underline, `F4` hint 11px), optional `PPN 11%` row when enabled, then `TOTAL` 28px/600 with the amount right.
- Pay bar: `sticky bottom-0`, 56px button + 8px padding, `surface`, `border-t`, button spans full width minus padding: `F2 Bayar Rp 10.000` — keycap `F2` 11px in a 18px `surface-2` square, label 14px/600, amount right-aligned tabular. Disabled (40% opacity) when cart empty, with `title`/`aria-describedby` "Keranjang kosong".
- Cart empty state: centered 200px block, `shopping-cart` 24px `ink-subtle`, `Keranjang kosong` 14px, `Scan atau ketik nama produk` 12px `ink-muted`. No illustration.

**Payment sheet** (`Modal` 440px, centered, `shadow-overlay`, radius 14; `Esc` closes, focus trapped, first field focused):

```
        ┌────────────────────────────────────────────────────┐
        │ Pembayaran                              [Esc]  ×   │ 20/600
        │ Metode                                             │ 11 label
        │ ┌──────┬──────┬────────┬───────┬────────┐           │
        │ │Tunai●│ QRIS │Transfer│ Debit │ Kasbon │           │ 32 segmented
        │ └──────┴──────┴────────┴───────┴────────┘           │
        │ ───────────────────────────────────────────────── │
        │ Total                                Rp 10.000     │ 14 + 16/600
        │ Diterima                                           │ 11 label
        │ ┌────────────────────────────────────────────────┐ │
        │ │ Rp 20.000                                      │ │ 40 tabular
        │ └────────────────────────────────────────────────┘ │
        │ [Uang pas] [20.000] [50.000] [100.000]             │ 28 chips
        │ Kembalian                            Rp 10.000     │ 28/600 green
        │ ───────────────────────────────────────────────── │
        │ ┌────────────────────────────────────────────────┐ │
        │ │        Enter   Simpan & cetak struk            │ │ 40 primary
        │ └────────────────────────────────────────────────┘ │
        └────────────────────────────────────────────────────┘
```

- Quick-tender chips compute: `Uang pas` = exact total; others = the note value, disabled when `< total`. Selecting a chip writes the numeric field (never a second state).
- Numeric field: `inputmode="numeric"`, digits only, thousands dots applied on input, prefix `Rp`; the raw integer is the model.
- Kembalian live, 28px, `success-ink`; `Rp 0` renders `ink-muted` at 20px so a no-change sale reads quieter than a real change.
- `Enter` submits; under-tender keeps it disabled with the inline reason `Diterima kurang Rp 2.500 dari total.` (`role="alert"`, 12px `danger-ink`).
- Method change: `Kasbon` swaps the tender block for `Pelanggan` combobox (search + `+ Pelanggan baru` inline) and a `DP` field defaulting to `0` with an `Uang pas` shortcut; total row relabels to `Sisa kasbon`.
- Non-cash: single read-only `Diterima = total` row, no kembalian, no chips.
- Submitting: button label swaps to `Menyimpan…` with a 12px inline `Spinner` **inside the button only** (the "no spinners" rule applies to page loads, not to a mutation in flight), inputs `disabled`, `Esc` suppressed once the request is in flight.

**Receipt panel** (replaces the cart body after success; cart header becomes `Selesai`, pay bar replaced by two buttons):

```
┌───────────────────────────────────┐ 340
│ ✓ Transaksi tersimpan             │ 12 success + 14/600
│ INV-20261214-0037                 │ 12 mono
│ 14 Des 2026 · 14:32 · Tunai       │ 12 muted
│ ─────────────────────────────────│
│ 2× Indomie Goreng      Rp 7.000   │
│ 1× Aqua 600ml          Rp 3.000   │
│ ─────────────────────────────────│
│ Total                 Rp 10.000   │ 16/600
│ Diterima              Rp 20.000   │
│ Kembalian             Rp 10.000   │ 14 success-ink
│ ─────────────────────────────────│
│ ┌───────────────────────────────┐ │
│ │  P  Cetak struk               │ │ 40 outline
│ └───────────────────────────────┘ │
│ ┌───────────────────────────────┐ │
│ │  F8  Transaksi baru           │ │ 40 primary
│ └───────────────────────────────┘ │
└───────────────────────────────────┘
```

`Cetak struk` opens `/struk/[id]?auto=1`. No auto-print from the register itself (surprising dialogs at a counter are worse than one extra click). Focus lands on `Transaksi baru`; `F8` and `Enter` both start a new sale and put focus back in search.

### 6.4 `/transaksi` — list

```
┌ Top bar 48 ──────────────────────────────────────────────────────────────┐
│ Transaksi                                        [14 Des 2026] [Rp…] [▾]  │
├──────────────────────────────────────────────────────────────────────────┤
│ Transaksi                                               [ Cetak ulang ]  │ 56 h1
│ ┌ Hari ini ┬ 7 hari ┬ Bulan ini ┬ Kustom ┐  ┌ Metode ▾ ┐ ┌ ⌕ no_struk ┐   │ 40 toolbar
│ └──────────┴────────┴───────────┴────────┘  └──────────┘ └────────────┘   │
│ ┌────────┬──────────┬────────────┬───────┬─────────┬──────────┬─────────┐ │ 30 thead
│ │ NO STRUK│ WAKTU   │ PELANGGAN  │ ITEM  │   TOTAL │ METODE   │ STATUS  │ │
│ ├────────┼──────────┼────────────┼───────┼─────────┼──────────┼─────────┤ │
│ │INV-…037│ 14:32:10 │ —          │   3   │  27.500 │ Tunai    │ Selesai │ │ 34
│ │INV-…036│ 14:18:44 │ Bu Siti    │   1   │   3.500 │ Kasbon   │ Aktif   │ │
│ │INV-…035│ 13:55:02 │ —          │   6   │  92.000 │ Tunai    │ Void    │ │
│ │ …      │          │            │       │         │          │         │ │
│ └────────┴──────────┴────────────┴───────┴─────────┴──────────┴─────────┘ │
│ 1–50 dari 312                                       [ ‹ ]  1/7  [ › ]     │ 40
└──────────────────────────────────────────────────────────────────────────┘
```

- Toolbar is one 40px row: range chips (28px segmented), method select (32px, 120px), search input (32px, 240px, placeholder `Cari no_struk`), spacer, `Ekspor` absent (out of scope).
- Money column right-aligned, `text-ink`. `Void` rows: amount `line-through` + `ink-muted`, status pill `danger`.
- Row click → detail. Keyboard: row is a link; `Tab` reaches the row, `Enter` opens. Row actions (`Cetak`) are a 28px icon button revealed on hover/focus, always visible at ≤1279px.
- Voided rows sort in place (no separate tab) so a corrected sale is findable by `no_struk`.

### 6.5 `/transaksi/[id]` — detail

```
┌ Top bar 48 ──────────────────────────────────────────────────────────────┐
│ Transaksi / INV-20261214-0037                            [Rp…] [Andi ▾]   │
├──────────────────────────────────────────────────────────────────────────┤
│ ‹ Transaksi   INV-20261214-0037  [Selesai]        [ Cetak ]  [ Void ]    │ 56
│ 14 Des 2026 14:32 · Kasir Andi · Tunai                                   │ 12 muted
├──────────────────────────────────────────────┬───────────────────────────┤
│ Item                                         │ Ringkasan                 │
│ ┌──────────┬────────┬────────┬────────┬─────┐│ ────────────────────────  │
│ │ PRODUK   │  QTY   │ HARGA  │  HPP   │ SUB ││ Subtotal      Rp 10.000  │ 34
│ ├──────────┼────────┼────────┼────────┼─────┤│ Diskon       −Rp    500  │
│ │Indomie   │   2    │  3.500 │  2.800 │7.000││ PPN 11%       Rp  1.045  │
│ │Aqua 600  │   1    │  3.000 │  2.200 │3.000││ Total         Rp 10.545  │ 14/600
│ └──────────┴────────┴────────┴────────┴─────┘│ Diterima      Rp 20.000  │
│  HPP dibekukan saat transaksi  PAID-0121     │ Kembalian     Rp  9.455  │
│ ┌──────────────────────────────────────────┐ │ ────────────────────────  │
│ │ Kas masuk tertaut  Kas · 14 Des · Tunai  │ │ Laba kotor    Rp    545  │ 14
│ │ Rp 10.545                          →     │ │ ────────────────────────  │
│ └──────────────────────────────────────────┘ │ [ Void transaksi ]        │ 32 danger
│                                              │  butuh alasan + no_struk  │
└──────────────────────────────────────────────┴───────────────────────────┘
```

Void dialog (480px): title `Void transaksi?`, body naming what reverses (2 item kembali ke stok · kas keluar Rp 10.545), `textarea` alasan (min 8, 3 rows, counter `8/…`), input `Ketik INV-20261214-0037 untuk konfirmasi`, danger confirm button disabled until both pass. Blocked-by-kasbon variant: dialog opens as `info` tone with the reason and a `Buka kasbon` link instead of a confirm button.

### 6.6 `/struk/[id]` — print layout

```
┌──────────────────────────────────────────────┐  ← print chrome hidden
│             Toko Sumber Rejeki               │  13/600 center
│        Jl. Melati 12, Bandung · 0812…        │  11 center
│                                              │
│ INV-20261214-0037                            │  12 mono
│ 14 Des 2026 14:32 · Kasir Andi               │  11
│ ────────────────────────────────────────────  │  1px dashed
│ Indomie Goreng                               │
│   2 × 3.500                       7.000      │  qty × harga left, subtotal right
│ Aqua 600ml                                   │
│   1 × 3.000                       3.000      │
│ ────────────────────────────────────────────  │
│ Subtotal                         10.000      │
│ Diskon                             −500      │
│ PPN 11%                           1.045      │
│ TOTAL                            10.545      │  14/600
│ Tunai                            20.000      │
│ Kembalian                         9.455      │
│ ────────────────────────────────────────────  │
│      Terima kasih, datang lagi               │  from struk_footer
│           WA 0812 3456 7890                  │
└──────────────────────────────────────────────┘
```

- Route prints at 80mm (`@page { size: 80mm auto; margin: 4mm }`), content width 72mm, monospace-free (Geist 11–14px), everything left/right justified with a flex row. Degrades at 58mm by shrinking to 52mm content; no toggle in v1.
- On screen (non-print) the same component renders centered on `bg` inside a 320px white sheet with `[ Cetak ]` (32px primary) and `[ Kembali ]` (32px ghost) above it, plus a `Tutup` on the tab. Print media hides those.
- Voided sale: 96px `VOID` watermark, `opacity: .12`, rotated −18°, plus a `STRUK VOID` line — still printable for the archive.
- `?auto=1` fires `window.print()` once after fonts settle; no param means a manual click. Story 37's "print-ready immediately" is satisfied by the screen rendering the full struk, not by hijacking the dialog on a reprint.

### 6.7 `/produk` — list + create sheet

```
┌ Top bar 48 ──────────────────────────────────────────────────────────────┐
│ Produk                                                    [Rp…] [Andi ▾]  │
├──────────────────────────────────────────────────────────────────────────┤
│ Produk  ·  412 aktif                     [ Kategori ]  [ + Produk baru ]  │ 56
│ ┌ ⌕ Cari nama atau SKU ────────┐ ┌Kategori ▾┐ ┌Stok▾┐ ┌ ⚠ Stok rendah ┐    │ 40
│ ┌──────────┬──────────────────┬──────────┬────────┬───────┬──────┬─────┐ │ 30
│ │ SKU      │ NAMA             │ KATEGORI │  JUAL  │ MODAL │ STOK │     │ │
│ ├──────────┼──────────────────┼──────────┼────────┼───────┼──────┼─────┤ │
│ │ 8991002  │ Indomie Goreng   │ Sembako  │  3.500 │ 2.800 │   24 │ ⋯   │ │ 34
│ │ 8991003  │ Aqua 600ml       │ Minuman  │  3.000 │ 2.200 │  3 ⚠ │ ⋯   │ │
│ │ 8991004  │ Teh Pucuk        │ Minuman  │  4.000 │ 3.100 │   41 │ ⋯   │ │
│ │ 8991005  │ Gula 1kg         │ Sembako  │ 14.000 │12.500 │    6 │ ⋯   │ │
│ └──────────┴──────────────────┴──────────┴────────┴───────┴──────┴─────┘ │
│ 1–50 dari 412                                       [ ‹ ]  1/9  [ › ]     │ 40
└──────────────────────────────────────────────────────────────────────────┘
```

- SKU in 12px mono. `STOK` right-aligned with `satuan` in `ink-muted` 11px (`24 pcs`); `⚠` + `warning-ink` when `stok <= stok_minimum`; `0` is `danger-ink`.
- `⋯` row menu (28px icon): `Ubah`, `Riwayat stok`, `Arsipkan`. Archive opens a confirm with the sentence "Produk arsip hilang dari kasir, riwayat tetap utuh." — no typed phrase (reversible).
- `+ Produk baru` opens a `Modal` 560px (not a new route): SKU, nama, kategori select (+ `+ Kategori` inline), satuan (datalist `pcs/bks/dus/kg`), harga jual, harga modal, stok minimum, and `Stok awal` (optional, with the 11px note "Dibukukan sebagai pergerakan masuk"). Inline errors under each field; SKU duplicate error is `role="alert"`.
- `Kategori` opens a 400px modal: ordered list with drag handles, rename inline, `+ Tambah`, delete disabled with tooltip when non-empty (story 57).
- `?new=1` auto-opens the create modal (linked from the register's empty search result).

### 6.8 `/produk/[id]` — edit + ledger

```
┌ Top bar 48 ──────────────────────────────────────────────────────────────┐
│ Produk / Indomie Goreng                                   [Rp…] [Andi ▾]  │
├──────────────────────────────────────────────────────────────────────────┤
│ ‹ Produk   Indomie Goreng   [Aktif]                  [ Arsipkan ]         │ 56
│ 8991002 · Sembako · pcs · stok 24 · modal Rp 2.800                        │ 12 muted
├──────────────────────────────────────┬───────────────────────────────────┤
│ Detail                               │ Pergerakan stok        [ Opname ]  │ 32 hdr
│ SKU        [8991002          ]       │ ┌────────┬──────┬──────┬───────┐   │
│ Nama       [Indomie Goreng   ]       │ │ TANGGAL│ JENIS│  QTY │ STOK  │   │ 30
│ Kategori   [Sembako        ▾ ]       │ ├────────┼──────┼──────┼───────┤   │
│ Satuan     [pcs             ▾ ]      │ │14 Des  │keluar│  −2  │   24  │   │ 34
│ Harga jual [Rp 3.500        ]        │ │14 Des  │masuk │ +48  │   26  │   │
│ Harga modal[Rp 2.800        ]        │ │12 Des  │koreksi│ −4  │   22  │   │
│ Stok min.  [40              ]        │ │10 Des  │awal  │ +30  │   30  │   │
│                                      │ └────────┴──────┴──────┴───────┘   │
│ Catatan: stok tidak bisa diubah      │ Sumber: Penjualan INV-…-0037 ·     │
│ di sini — pakai Opname.  11 muted    │ Kulakan · Opname · Awal            │
│ ┌──────────────┐                     │                     [ Lihat semua ]│
│ │ Simpan       │                     │                                    │
│ └──────────────┘                     │                                    │
└──────────────────────────────────────┴───────────────────────────────────┘
   440px fixed                            minmax(0,1fr)
```

- `JENIS` pill: `masuk` success, `keluar` neutral, `koreksi` warning. `STOK` is `stok_setelah`, right-aligned — this column is why the ledger is trustworthy (story 50).
- Save button disabled until dirty; sticky footer inside the 440px column so a long page never hides the action.
- `Rp` inputs: text field with numeric formatting on blur, digits-only on focus (no `type=number` spinners).

### 6.9 `/stok` — overview

```
┌ Top bar 48 ──────────────────────────────────────────────────────────────┐
│ Stok                                                      [Rp…] [Andi ▾]  │
├──────────────────────────────────────────────────────────────────────────┤
│ Stok  ·  3 di bawah minimum        [ + Kulakan ]   [ Opname ]             │ 56
│ ┌ Nilai stok (modal) ──┬ Nilai stok (jual) ──┬ Potensi margin ──┐         │
│ │ Rp 18.420.000        │ Rp 27.950.000       │ Rp 9.530.000     │         │ 72
│ └──────────────────────┴─────────────────────┴─────────────────┘         │
│ Di bawah minimum                              Lihat semua produk →        │ 32 hdr
│ ┌──────────┬──────────────┬────────┬────────┬──────────┬────────────────┐ │
│ │ SKU      │ PRODUK       │  STOK  │ MINIMUM│  KURANG  │ AKSI           │ │ 30
│ │ 8991003  │ Aqua 600ml   │    3 ⚠ │     12 │        9 │ [Kulakan]      │ │ 34
│ │ 8991005  │ Gula 1kg     │    6 ⚠ │     10 │        4 │ [Kulakan]      │ │
│ └──────────┴──────────────┴────────┴────────┴──────────┴────────────────┘ │
│ Pergerakan terakhir                                                       │ 32 hdr
│ ┌──────────┬──────────────┬────────┬───────┬──────────┬─────────────────┐ │
│ │ WAKTU    │ PRODUK       │ JENIS  │  QTY  │  STOK    │ SUMBER          │ │
│ │ 14:32    │ Indomie      │ keluar │   −2  │    24    │ Penjualan …037  │ │
│ │ 11:04    │ Aqua 600ml   │ masuk  │  +48  │    26    │ Kulakan         │ │
│ └──────────┴──────────────┴────────┴───────┴──────────┴─────────────────┘ │
│ [ Lihat semua pergerakan ]                                                │ 32
└──────────────────────────────────────────────────────────────────────────┘
```

Section headers (`32px`, `surface-2` fill, 11px uppercase label + right link) replace cards; the page is one long dense surface, not a grid of boxes. Stok value cards are plain 72px stat strips with 1px dividers, not floating cards.

### 6.10 `/stok/kulakan` — form (880px centered)

```
┌ Top bar 48 ──────────────────────────────────────────────────────────────┐
│ Stok / Kulakan                                                            │
├──────────────────────────────────────────────────────────────────────────┤
│ ‹ Stok   Kulakan baru                              [ Batal ] [ Simpan ]   │ 56
│ Supplier (opsional) [ Toko Grosir Melati        ]   Tanggal [14 Des 2026] │ 40
│ ┌ ⌕ Tambah produk: cari nama atau SKU ───────────────────────────────────┐│ 40
│ └────────────────────────────────────────────────────────────────────────┘│
│ ┌──────────────┬─────┬────────────────┬──────────────┬──────────────────┐ │ 30
│ │ PRODUK       │ QTY │ MODAL / UNIT   │ SUBTOTAL     │                  │ │
│ ├──────────────┼─────┼────────────────┼──────────────┼──────────────────┤ │
│ │ Indomie      │ [48]│ [Rp 2.800   ]  │ Rp 134.400   │ [×]              │ │ 44
│ │ Aqua 600ml   │ [24]│ [Rp 2.200   ]  │ Rp  52.800   │ [×]              │ │
│ └──────────────┴─────┴────────────────┴──────────────┴──────────────────┘ │
│  72 produk                                                            │
│ ┌──────────────────────────────────────────────────────────────────────┐ │
│ │ 2 produk · TOTAL KULAKAN            Rp 187.200   [ Simpan kulakan ]  │ │ 56 sticky
│ └──────────────────────────────────────────────────────────────────────┘ │
│  Simpan = 1 kas keluar Rp 187.200 + harga modal diperbarui.   11 muted    │
└──────────────────────────────────────────────────────────────────────────┘
```

- Detail lines are 44px (money + editable inputs justify the extra height; 34px is for read-only rows).
- Modal/unit prefills `products.harga_modal` and selects its text on focus so an override is one keystroke (story 56). The `Simpan` confirm repeats the total and the kas direction.
- Keyboard: `⌕` field focuses on load, type → `Enter` adds the top match, focus jumps to the qty cell of the new line; `Tab` walks qty → modal → next line. `Esc` in the search closes the suggestion overlay only.

### 6.11 `/stok/opname` — form

```
┌ Top bar 48 ──────────────────────────────────────────────────────────────┐
│ Stok / Opname                                                             │
├──────────────────────────────────────────────────────────────────────────┤
│ ‹ Stok   Opname 14 Des 2026                     [ Batal ] [ Simpan ]       │ 56
│ [Semua] [Minuman●] [Rokok] [Sembako] [Snack]      ⌕ [ Cari produk ]        │ 36
│ ┌──────────────┬──────────┬──────────────┬──────────┬───────────────────┐ │ 30
│ │ PRODUK       │ SISTEM   │ HASIL HITUNG │ SELISIH  │                   │ │
│ ├──────────────┼──────────┼──────────────┼──────────┼───────────────────┤ │
│ │ Aqua 600ml   │       26 │ [ 22       ] │    −4 ⚠  │                   │ │ 44
│ │ Indomie      │       24 │ [ 24       ] │  cocok   │                   │ │ 44
│ │ Teh Pucuk    │       41 │ [          ] │    —     │                   │ │ 44
│ └──────────────┴──────────┴──────────────┴──────────┴───────────────────┘ │
│ Alasan *  [ Stock opname mingguan; 4 aqua pecah            ]  12 muted    │ 76
│ ┌──────────────────────────────────────────────────────────────────────┐ │
│ │ 1 penyesuaian · 12 dihitung          [ Simpan opname ]                │ │ 56 sticky
│ └──────────────────────────────────────────────────────────────────────┘ │
│  Baris dengan selisih 0 tidak menulis pergerakan.           11 muted      │
└──────────────────────────────────────────────────────────────────────────┘
```

- `HASIL HITUNG` input 44px tall, right-aligned tabular, `inputmode="numeric"`, empty = unmeasured (excluded), `0` is a valid count.
- `SELISIH` computed live: `+N` warning, `−N` danger, `cocok` success pill, `—` muted. Row gets a 2px left border in the same tone.
- Alasan is required and the submit is disabled until at least one non-zero difference exists **and** alasan ≥ 8 chars; the disabled reason is written in the sticky bar, not a tooltip.
- Only products the owner touched are submitted; server-side each becomes one `koreksi` with the same `ref_id`.

### 6.12 `/kas` — cash book + close

```
┌ Top bar 48 ──────────────────────────────────────────────────────────────┐
│ Kas                                                       [Rp…] [Andi ▾]  │
├──────────────────────────────────────────────────────────────┬───────────┤
│ Kas  ·  14 Des 2026                          [ + Kas masuk ] │ Saldo     │ 56
│                                              [ + Kas keluar] │           │
│ ┌[14 Des] [7 hari] [Bulan ini] ┐ ┌Arah ▾┐ ┌Kategori ▾┐      │ Rp        │
│ └──────────────────────────────┘ └──────┘ └───────────┘      │ 1.240.000 │ 28
│ ┌────────┬──────────────┬────────┬──────────┬──────────┬────┐│ dihitung  │
│ │ WAKTU  │ KETERANGAN   │SUMBER  │   MASUK  │  KELUAR  │SALDO││ 11 muted  │
│ ├────────┼──────────────┼────────┼──────────┼──────────┼────┤├───────────┤
│ │14:32   │ INV-…-0037   │penjualan│  27.500 │        — │1.240││ Tutup buku│
│ │11:04   │ Grosir Melati│kulakan │        — │ 187.200  │1.212││ ┌───────┐ │
│ │09:12   │ Bu Siti      │kasbon  │  50.000 │        — │1.399││ │ Buka  │ │
│ │08:40   │ Listrik      │manual  │        — │ 150.000  │1.349││ └───────┘ │
│ │…       │              │        │          │          │    ││ satu kali │
│ └────────┴──────────────┴────────┴──────────┴──────────┴────┘│ per hari  │
│ 1–50 dari 184                                    [ ‹ ] 1/4   │ 11 muted  │
└──────────────────────────────────────────────────────────────┴───────────┘
                                              300px aside (sticky)
```

- `SALDO` is the running balance after each row (derived, never stored), right-aligned, 600 weight — it is the column the owner reads.
- Direction colour: hanya `MASUK` gets `success-ink` amounts, `KELUAR` gets `danger-ink`; the other column shows `—` in `ink-subtle`.
- Manual entry modal 440px: segmented `Masuk | Keluar`, kategori select (`modal`, `listrik`, `sewa`, `gaji`, `prive`, `lain-lain`, `koreksi_manual`), nominal, keterangan. After save, the row appears with a `manual` source chip and no edit affordance — correction path is a new opposite entry (story 70), stated in the toast: "Entri kas tidak bisa diubah. Koreksi dengan entri lawan."
- Close dialog 440px as described in §5.7; after close the aside becomes a read-only card (`Tutup buku · selisih Rp −5.000`) with a `Lihat catatan` expander.

### 6.13 `/kasbon` — list + pelanggan directory

```
┌ Top bar 48 ──────────────────────────────────────────────────────────────┐
│ Kasbon                                                    [Rp…] [Andi ▾]  │
├──────────────────────────────────────────────────────────────────────────┤
│ Kasbon  ·  Rp 385.000 dari 9 pelanggan        [ + Kasbon manual ]         │ 56
│ ┌ Kasbon ● ┬ Pelanggan ┐          ⌕ [ Cari pelanggan ]  [Aktif ▾]          │ 36
│ └──────────┴───────────┘                                                  │
│ ┌────────────────┬─────────┬───────────┬────────┬───────┬────────────────┐│ 30
│ │ PELANGGAN      │ TELEPON │ NOMINAL   │  SISA  │ UMUR  │ AKSI           ││
│ ├────────────────┼─────────┼───────────┼────────┼───────┼────────────────┤│
│ │ Warung Ani     │ 0812…   │ 180.000   │ 180.000│ 41 hr │ [Bayar]        ││ 34
│ │ Bu Siti        │ 0813…   │ 120.000   │  70.000│ 28 hr │ [Bayar]        ││
│ │ Pak Budi       │ —       │  85.000   │  85.000│ 12 hr │ [Bayar]        ││
│ └────────────────┴─────────┴───────────┴────────┴───────┴────────────────┘│
│ 9 kasbon aktif                                                            │
│                                                                            │
│ Tab Pelanggan:                                                             │
│ ┌────────────────┬─────────┬───────────┬────────┬─────────────────────────┐│
│ │ NAMA           │ TELEPON │ OUTSTANDING│ KASBON│ AKSI                    ││
│ │ Warung Ani     │ 0812…   │   180.000  │   2   │ [Lihat kasbon]          ││
│ └────────────────┴─────────┴───────────┴────────┴─────────────────────────┘│
└──────────────────────────────────────────────────────────────────────────┘
```

- Grouped per pelanggan by default (story 78): a pelanggan with 2 kasbon renders one header row (nama 13/600 + total sisa 13/600) and its kasbon rows indented 12px beneath, oldest first, `UMUR` in days.
- `UMUR` > 30 days → `warning-ink`; > 60 → `danger-ink` (the collection nudge).
- `[Bayar]` opens the 400px payment modal (nominal + tanggal, `Sisa setelah: Rp X` preview) instead of leaving the list — one fewer navigation for the most frequent action.
- `+ Kasbon manual` modal: pelanggan (search + `+ baru`), nominal, keterangan, jatuh tempo optional.
- `[Lihat kasbon]` on the Pelanggan tab navigates to `/kasbon?pelanggan=<id>` (filtered list), not a new route.

### 6.14 `/kasbon/[id]` — detail

```
┌ Top bar 48 ──────────────────────────────────────────────────────────────┐
│ Kasbon / Warung Ani                                     [Rp…] [Andi ▾]    │
├──────────────────────────────────────────────────────────────────────────┤
│ ‹ Kasbon   Warung Ani  0812…   [Aktif]                        [Hapuskan]   │ 56
│ Dibuat 3 Nov 2026 · dari penjualan INV-20261103-0012 · jatuh tempo —      │ 12 muted
├──────────────────────────────────────┬───────────────────────────────────┤
│ Riwayat pembayaran                   │ Sisa kasbon                       │
│ ┌──────────┬──────────┬──────────────┐│ Rp 180.000                        │ 28/600
│ │ TANGGAL  │ NOMINAL  │ KAS          ││ dari Rp 180.000                   │ 11 muted
│ ├──────────┼──────────┼──────────────┤│ ────────────────────────────────  │
│ │ 14 Des   │  50.000  │ masuk · manual││ Bayar                             │ 11 label
│ │ 02 Des   │  30.000  │ masuk · manual││ Nominal [ Rp 50.000        ]      │ 40
│ └──────────┴──────────┴──────────────┘│ Tanggal [ 14 Des 2026     ]      │ 40
│ Belum ada pembayaran.                 │ Sisa setelah: Rp 130.000          │ 12 muted
│                                       │ ┌───────────────────────────────┐ │
│                                       │ │ Simpan pembayaran             │ │ 40
│                                       │ └───────────────────────────────┘ │
│                                       │ Masuk ke kas otomatis             │
└──────────────────────────────────────┴───────────────────────────────────┘
```

- Payment panel is a right 320px sticky column, always visible on an `aktif` kasbon — the single job of this page.
- Nominal input pre-fills `sisa` (full settlement is the common case); `Simpan` disabled when `0 < nominal > sisa` with the inline reason.
- Lunas: panel collapses to a success card `Lunas 14 Des 2026`, history stays. Dihapuskan: danger card with reason.
- `Hapuskan` dialog: reason (min 8) + konfirmasi typed amount. It writes **no** kas entry — the copy must say so: "Kasbon dihapuskan tanpa mencatat uang masuk."

### 6.15 `/laporan` — reports

```
┌ Top bar 48 ──────────────────────────────────────────────────────────────┐
│ Laporan                                    [14 Des 2026 ▾] [Rp…] [▾]     │
├──────────────────────────────────────────────────────────────────────────┤
│ Laporan                    [Hari ini] [7 hari●] [Bulan ini] [Kustom]     │ 56
│ 8–14 Des 2026                                                             │ 12 muted
│ ┌ Omzet ────────┬ HPP ──────────┬ Laba ─────────┬ Margin ─┬ Trx ────────┐ │
│ │ Rp 18.240.000 │ Rp 13.180.000 │ Rp 5.060.000  │ 27,7%   │ 214          │ │
│ └───────────────┴───────────────┴───────────────┴─────────┴──────────────┘ │
│ Per hari                                                                   │ 32 hdr
│ ┌──────────┬────────────┬────────────┬────────────┬─────┬────────────────┐ │
│ │ TANGGAL  │ OMZET      │ HPP        │ LABA       │ TRX │                │ │
│ │ 14 Des   │ 2.480.000  │ 1.868.000  │ 612.000    │  37 │ ████████████   │ │ 34
│ │ 13 Des   │ 2.210.000  │ 1.712.000  │ 498.000    │  31 │ ██████████     │ │
│ └──────────┴────────────┴────────────┴────────────┴─────┴────────────────┘ │
│ ┌ Top produk (qty) ────────────────┬ Metode pembayaran ─────────────────┐ │
│ │ Indomie      312  ██████████     │ Tunai     Rp 12.100.000  66%       │ │
│ │ Aqua 600ml   188  ██████         │ QRIS      Rp  3.400.000  19%       │ │
│ │ Teh Pucuk    141  █████          │ Transfer  Rp  1.900.000  10%       │ │
│ │ …  [ qty | omzet ]               │ Debit / Kasbon …                   │ │
│ └──────────────────────────────────┴────────────────────────────────────┘ │
│ ┌ Stok ────────────────────────────┬ Kas ──────────────────────────────┐  │
│ │ Nilai modal   Rp 18.420.000      │ Saldo akhir   Rp 1.240.000        │  │
│ │ Nilai jual    Rp 27.950.000      │ Masuk         Rp 12.100.000       │  │
│ │ Potensi margin Rp 9.530.000      │ Keluar        Rp 11.890.000       │  │
│ └──────────────────────────────────┴───────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────┘
```

- Range picker presets map to `tanggal` bounds server-side; `Kustom` reveals two date inputs in the top bar. Same numbers as `/kas` for the same range (story 90) — one query module.
- Bars are `BarRow` (div width % + `primary-soft` track), not a chart library. Only the sparkline is an SVG polyline.
- Top produk toggles `qty | omzet` with a 28px segmented control in the section header.
- `Void` never appears: every figure filters `status='selesai'` (story 91). A footnote states it once: "Transaksi void tidak dihitung."
- Empty range: KPI strip renders zeros, tables render one row-less `EmptyState` each ("Tidak ada penjualan pada rentang ini").

### 6.16 `/pengaturan` — settings (720px content, 4 tabs)

```
┌ Top bar 48 ──────────────────────────────────────────────────────────────┐
│ Pengaturan                                                [Rp…] [Andi ▾]  │
├──────────────────────────────────────────────────────────────────────────┤
│ Pengaturan                                                               │ 56
│ [Toko●] [Struk & pajak] [Stok] [Akun]                                    │ 36
│ ┌──────────────────────────────────────────────────────────────────────┐ │
│ │ Profil toko                                                          │ │ 40 hdr
│ │ Nama toko    [ Toko Sumber Rejeki                  ]                  │ │ 40
│ │ Alamat       [ Jl. Melati 12, Bandung              ]  (2 rows)        │ │ 64
│ │ Telepon      [ 0812 3456 7890                      ]                  │ │ 40
│ ├──────────────────────────────────────────────────────────────────────┤ │
│ │ Pajak (PPN)                            [ ○ mati ]                    │ │ 40
│ │ Persen       [ 11 ]%        hanya muncul saat aktif                   │ │ 40
│ ├──────────────────────────────────────────────────────────────────────┤ │
│ │ Teks footer struk                                                    │ │
│ │ [ Terima kasih, datang lagi                    ]                     │ │ 64
│ │ [ WA 0812 3456 7890                            ]                     │ │ 64
│ └──────────────────────────────────────────────────────────────────────┘ │
│ ┌──────────────────────────────────────────────────────────────────────┐ │
│ │              [ Simpan perubahan ]   (disabled sampai kotor)           │ │ 56 sticky
│ └──────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────┘
```

- Tabs: `Toko` (nama, alamat, telepon), `Struk & pajak` (PPN toggle + persen, footer text, struk preview 240px on the right), `Stok` (toggle `Izinkan penjualan saat stok habis` — see §11 Q1), `Akun` (PIN saat ini, PIN baru, ulangi; `Nama kasir` label).
- Every field is a visible label + input; no placeholder-as-label anywhere. Save is per-tab, one sticky footer, disabled until dirty, toast on success.
- PPN toggle uses `role="switch"`; when off, the percent field is hidden entirely (not disabled) and the Laporan/struk hide the tax row.
- "Setiap perubahan berlaku pada transaksi berikutnya" 11px note under the sticky footer (story 96).

---

## 7. Component inventory

24 components, all hand-built in `src/components/ui/` with Tailwind classes and inline SVG. No new dependency. Sizes are exact; every interactive element has a `:focus-visible` ring from the global rule, so "focus" is omitted from each list except where it behaves unusually.

| # | Component | Props sketch | Required states |
| --- | --- | --- | --- |
| 1 | `Button` | `{variant: primary\|secondary\|ghost\|danger\|dangerGhost, size: sm\|md\|lg, iconLeft?, iconRight?, loading?, full?, disabled}` — h 28/32/40, px 10/12/16, radius 6, text 12/13/13, weight 500 | default, hover (`primary-hover` / `surface-2`), active, disabled (0.45 opacity, `cursor-not-allowed`), loading (label swaps, spinner 12px, width locked), full-width |
| 2 | `IconButton` | `{icon, label (required → aria-label), size: 24\|28\|32\|44, variant: ghost\|outline\|danger, pressed?, badge?}` — square, radius 6 | default, hover `surface-2`, pressed (`aria-pressed` → `primary-soft` + `primary-ink`), disabled |
| 3 | `Input` | `{value, onChange, size: 32\|40\|44, prefix?, suffix?, invalid?, mono?, numeric?, readonly?, disabled}` | default, hover (`border-strong`), focus (ring + `border-primary`), invalid (`border-danger` + `aria-invalid`), disabled (`surface-2`, `ink-subtle`), readonly |
| 4 | `Select` | `{value, onChange, options: {value,label}[], placeholder?, size}` — native `<select>` + chevron overlay, appearance-none | default, focus, invalid, disabled, placeholder |
| 5 | `Field` | `{label (visible, 14/500), hint?, error?, required?, htmlFor, children}` — 6px label→control gap, error replaces hint, `aria-describedby` wired | default, required (`*` in `danger` + `aria-required`), hint, error (`role="alert"`, 12px `danger-ink`) |
| 6 | `Card` / `Panel` | `{title?, action?, padded: 0\|12\|16, dense?, children}` — 1px border, radius 10, `surface`, no shadow | default, with-header (40px, 13/600 + right action), interactive (`hover:border-strong`), selected (`border-primary` + 1px ring) |
| 7 | `StatCard` | `{label: 11 uppercase, value: 28\|34, delta?, deltaDir: up\|down\|none, hint?, href?}` | default, loading (skeleton value), delta positive (`success-ink`), delta negative (`danger-ink`), link (hover border) |
| 8 | `DataTable` | `{columns: {key, header, align: left\|right, width, sortable, mono}[], rows, rowKey, loading, empty, stickyHeader (30px), rowHeight 34\|44, onRowClick, rowActions}` — `th scope="col"`, `caption` visually hidden, money `text-right tabular` | loading (8 skeleton rows), empty (`EmptyState` in `tbody`), sortable (chevron, `aria-sort`), row hover `surface-2`, row selected (`primary-soft`), dense vs comfortable |
| 9 | `Badge` / `StatusPill` | `{tone: neutral\|success\|warning\|danger\|info\|primary, size: 18\|20, dot?, children}` — radius full, 11px/500, 2px 6px padding | 6 tones, with/without dot, `VOID` and `Lunas` are the only uppercase variants |
| 10 | `Tabs` / `CategoryChips` | `{items: {value,label,count?}[], value, onChange, variant: underline\|chip, scroll: boolean}` — roving tabindex, ArrowLeft/Right, `role="tablist"` | underline default, chip default (`surface` + border), hover, selected (`primary-soft`/underline), disabled, overflow-scroll with edge fade |
| 11 | `Modal` / `Sheet` | `{open, onClose, title, size: 400\|440\|480\|560\|720, side?: center\|right, footer?, closeOnEsc: true}` — focus trap, `aria-modal`, `aria-labelledby`, scroll lock, restore focus | opening (120ms fade+4px rise; 0ms reduced-motion), open, submitting (inputs disabled, Esc suppressed), error (inline alert, stays open) |
| 12 | `Toast` | `{tone: success\|danger\|info\|warning, title, description?, action?, duration: 4000\|0}` — bottom-right 320px, radius 10, `shadow-popover`, stack max 3 | success (4s auto), error (persist, manual dismiss, `role="alert"`), with action (`Urungkan`/`Lihat kas`), leaving (fade) |
| 13 | `EmptyState` | `{icon, title: 16/600, hint: 14 muted, action?, compact?}` — 200px (compact 120px), centered, inside the panel not the page | default, compact (table body), with-action, search-no-result variant |
| 14 | `PageHeader` | `{title: 20/600, subtitle?: 12 muted, back?: href, actions: ReactNode}` — 56px, `border-b` off (the table provides it) | default, with-back, with-subtitle, actions-wrap (≤1024) |
| 15 | `Toolbar` + `SearchInput` | `{children}` 40px flex row, gap 8, wrap at ≤1100; `SearchInput {value,onChange,placeholder,shortcutHint?,clearable,autoFocus}` 32\|40px with 14px icon | default, focused (`border-primary`), with-value (clear `×`), disabled, no-result (input border unchanged, message in body) |
| 16 | `Pagination` | `{page, pageSize: 50, total, onPage}` — `1–50 dari 312` 12px left, `‹ 1/9 ›` 28px buttons right | default, first page (prev disabled), last page (next disabled), loading (numbers dim) |
| 17 | `Sparkline` | `{data: number[], width: 120, height: 28, tone: primary, ariaLabel}` — inline `<svg>`, `<polyline>`, last-point dot r=2 | default, flat (all zeros → baseline + "belum ada data"), loading (skeleton bar) |
| 18 | `BarRow` | `{value, max, tone, label, valueLabel}` — 4px track `surface-2` + fill div; used in Laporan | default, zero, over-max (clamped), hover (shows exact value tooltip) |
| 19 | `Money` | `{value: number\|string, size: 12\|13\|14\|16\|20\|28\|34, tone: default\|muted\|positive\|negative\|strike, signed?: boolean}` — `Rp` prefix 0.85em `ink-muted`, digits `ink`, `tabular-nums`, `-Rp` for negatives | default, muted, positive (`success-ink`), negative (`danger-ink`), strike (void rows), loading (skeleton width 72px) |
| 20 | `QtyStepper` | `{value, min: 1, onChange, size: 24\|32, removeAtMin: boolean}` — `[−][value][+]`, 24px buttons in the cart | default, at-min (`−` becomes trash icon), max (disabled `+`), busy (buttons disabled during server write) |
| 21 | `Keypad` | `{onDigit, onBackspace, onClear, onEnter, disabled}` — 3×4 grid, 44px keys, radius full, `pcs` glyphs 1–9, `0`, `⌫`, `↵` | default, pressed, disabled; only rendered on `pointer: coarse` |
| 22 | `ConfirmDialog` | `{title, body: ReactNode, confirmLabel, tone: danger\|primary, requireReason?: {min: 8}, requirePhrase?: string, onConfirm}` — built on `Modal` 480px | default (confirm disabled until requirements met), reason-filled, phrase-mismatch (inline hint), submitting, server-error (stays open) |
| 23 | `Skeleton` | `{variant: text\|row\|card\|tile\|stat\|chart, count, width?}` — `surface-3` base, `animate-pulse` | static under `prefers-reduced-motion`; one-shimmer only |
| 24 | `NavItem` / `Sidebar` / `TopBar` | `{items, active, collapsed, onToggle}` — 34px rows, 216/56px, tooltip when collapsed | expanded, collapsed (tooltip on hover/focus), active, hover, badge-dot |

Patterns that are **not** components (composition only, to keep the count down): the register layout, cart column, product tile, payment sheet content, struk layout, receipt panel, range picker (a `Tabs` + two `Input`s), and the overview section header (`Card` with a dense header). Each is written once inside its route's local `_components` folder.

---

## 8. Interaction + keyboard

### 8.1 Register shortcuts

The spec's §"UI surfaces" line names `F2` for search and `F9` for pay. **This doc overrides it** — the owner brief fixes `F2` = Bayar. Implementers follow this table; the spec text is stale on that one line.

| Key | Scope | Action |
| --- | --- | --- |
| `/` | global on `/kasir` | Focus and select the search field |
| `F2` | global on `/kasir`, cart non-empty | Open the payment sheet |
| `F4` | global on `/kasir`, cart non-empty | Open the discount modal |
| `F8` | receipt panel visible | Start a new sale, focus search |
| `Esc` | sheet/modal open | Close (no-op while a mutation is in flight) |
| `Esc` | search focused with text | Clear the query |
| `Enter` | search focused | Add the top match (exact SKU wins), clear the field |
| `ArrowDown` / `ArrowUp` | search focused | Move the roving focus across visible tiles |
| `Enter` | tile focused | Add that tile |
| `+` / `-` | cart line focused | Increment / decrement qty (removal at 1) |
| `Delete` | cart line focused | Remove the line |
| `Enter` | payment sheet | Submit (disabled state still blocks under-tender) |
| `Tab` / `Shift+Tab` | everywhere | Native order; the cart is a normal tabbable region |
| `?` | global on `/kasir` | 320px shortcut cheatsheet overlay (read-only; lists this table) |

Nothing is bound to a plain letter (`a`–`z`) except `/`, so scanner input is never swallowed. Every shortcut is also a visible control — no keyboard-only capability.

### 8.2 Focus order

- **Register on load:** search input → (`Tab`) category chips → tiles → cart lines (each line: `−`, qty value, `+`) → discount → pay. The receipt panel puts focus on `Transaksi baru`; after it fires, focus returns to search.
- **Back office on route change:** focus moves to the page `h1` (tabindex -1), announced by screen readers; the scroll container resets to top. No focus jump into the first filter.
- **Modal/sheet:** trap inside, first meaningful field focused (payment → tender field; confirm → the reason textarea; discount → amount), `Esc` closes, focus returns to the trigger element.
- **Toast:** never steals focus; `role="status"` (success/info) or `role="alert"` (error). An actionable toast is reachable by `Alt+T`? No — skip the extra binding; the action is duplicated in the page.
- **Skip link:** `Lewati ke konten` as the first focusable element in the app shell, visible on focus, jumps to `#main`.

### 8.3 Destructive confirmation rules

| Action | Rule |
| --- | --- |
| Remove cart line | None. Immediate, reversible by re-adding. |
| Clear cart (≥5 lines) | 1-click confirm dialog. Below 5 lines: immediate. |
| Void transaksi | Reason ≥ 8 chars **and** typed `no_struk`. Server re-checks kasbon payments. |
| Hapuskan kasbon | Reason ≥ 8 chars **and** typed `sisa` amount, formatted. |
| Tutup buku | Number confirmation only (shows selisih); no typing. It is one-per-date and irreversible by schema. |
| Archive produk | Plain confirm dialog, no typing (reversible). |
| Delete kategori | Blocked with an explanation when non-empty; otherwise plain confirm. |
| Save settings | No confirm (cheap). |
| Ubah PIN | Current PIN + new + repeat. |

Principle: typed confirmation is reserved for actions that rewrite money history. Everything else gets at most one dialog, and cheap reversible actions get none.

### 8.4 Optimistic vs server-confirmed

The spec forbids optimistic stok/kas writes (story 100). Therefore:

| Interaction | Feedback model |
| --- | --- |
| Add/remove cart line, qty, discount, method, tender | **Optimistic, client-only.** No server involved; instant. The cart is the only optimistic surface. |
| Checkout | **Server-confirmed.** Button → loading, inputs disabled, cart frozen. Failure leaves the cart byte-identical and shows the error inline + toast. Success clears the cart and shows the receipt. |
| Any other mutation (produk, kas, kasbon, opname, kulakan, close, settings) | **Server-confirmed.** Form stays filled, submit disabled while pending, success → toast + router refresh (or a redirect). No row is added to the DOM before the server says so. |
| Filters, pagination, range | Optimistic query params + a 20px progress bar under the toolbar (the only progress indicator, since tables keep their previous rows visible via `useTransition`) |
| Logout | Server-confirmed, no UI state to lose. |

### 8.5 Loading

- **Initial page load: skeletons only, never a spinner.** Each route ships a `loading.tsx` using `Skeleton` with the exact geometry of its final content (rows 34px × 8, stat 72px, tiles 56px × 12), so there is no layout shift.
- Above 300ms, skeletons persist; there is no flash below 150ms because the server component renders in one pass (no `mounted` flicker).
- **Refetches keep old data** and show the 2px `primary` progress bar under the toolbar; the table dims to 60% opacity only after 600ms.
- Spinners exist in exactly two places: inside a submitting button, and inside an icon button that is saving a single row (28px, 14px spinner).
- Skeletons render static (no pulse) under `prefers-reduced-motion: reduce`.

### 8.6 Motion

120ms `ease-out` for hover/enter, 180ms for modal/sheet, 0ms for anything that moves a money figure. Only `opacity` and `transform` animate. One global reduced-motion rule zeroes both. No page transitions, no carth growth animation, no number count-ups.

---

## 9. Accessibility requirements

Baseline for every page: one `main` landmark plus `nav` (back office), one `h1`, headings descend without skipping, all text `#1A1A17` or `#6B6B63` on `#FFFFFF`/`#F7F7F5` (17.4:1 / 5.4:1), focus ring 2px `#4338CA` with 2px offset, `lang="id"` on `<html>`, `title` per route (`Transaksi · Toko Sumber Rejeki`).

| Page | Landmarks & headings | Tables / forms | Keyboard | Live regions & contrast |
| --- | --- | --- | --- | --- |
| `/masuk` | `main`, `h1` = shop name + form legend | PIN field: visible label `PIN`, `autocomplete="current-password"`, `aria-describedby` → error | Single tab stop → submit; `Enter` always submits; keypad buttons have text (`Hapus`, `Masuk`) | Throttle + wrong-PIN in `role="alert"`; error text `danger-ink` 8.7:1 |
| `/setup` | `main`, `h1` `Siapkan toko` | Three labelled fields, each error tied by `aria-describedby`; group `fieldset`+`legend` for the PIN pair | Focus starts at `Nama toko` | Error region `role="alert"` |
| `/` | `main`, `h1` `Dashboard`, sections `h2` (`Ringkasan hari ini`, `Omzet 7 hari`, `Stok`, `Kasbon`, `Transaksi terakhir`) | Stat grid is a `dl` (not a table); sparkline has `role="img"` + `aria-label` "Omzet 7 hari: … tertinggi Rp X pada 12 Des" | All panels reachable by `Tab`; panel headers are not links (the `→` link is a real link with visible text) | Kas figure and omzet are plain text (no live region — page load is one shot) |
| `/kasir` | `main`, `h1` = `Kasir` (visually hidden, 1px clip), regions: `role="search"`, `role="region" aria-label="Keranjang"` | Product tile is a `<button>`; cart line qty input is `<input type="number" inputmode="numeric" aria-label="Qty Indomie Goreng">`; pay bar is a `<button>` | Full path in §8.1; every shortcut also a button; 44px min targets root-cause: tiles ≥56px, steppers 44px on coarse pointers | Cart total `aria-live="polite"` (announces `Total Rp 10.000` on change, debounced 300ms); checkout errors `role="alert"`; money `ink` 17:1 |
| `/transaksi` | `main`, `h1`, `table` with `caption` (visually hidden) | `th scope="col"`, money `text-right` + `tabular-nums`; filters are `fieldset`+`legend` `Filter` on ≤1024, one labelled select each on desktop | Range chips are `role="tablist"`-like radio group → arrow keys; row `Tab` then `Enter` | Result count `aria-live="polite"` (`50 dari 312 transaksi`); voided amount `ink-muted` but still ≥4.5:1 |
| `/transaksi/[id]` | `main`, `h1` = `no_struk`, `h2` `Item`, `h2` `Ringkasan` | Detail table `th scope="col"`; void dialog fields labelled, phrase input `aria-describedby` hint | Dialog traps focus; `Esc` closes before submit | Void banner `role="status"`; block reason `role="alert"` |
| `/struk/[id]` | `main` only, no headings needed for print; screen version has `h1` `Struk INV-…` | Receipt is a `dl`/table hybrid — use a `table` with `th scope="row"` for lines so qty/price pairs read correctly | `Cetak` and `Kembali` are first focusables; nothing depends on hover | Print: black on white, ≥7:1; the `VOID` watermark is `aria-hidden` with a textual `STRUK VOID` line instead |
| `/produk` | `main`, `h1`, `table` | Sortable headers are `<button>` inside `th` with `aria-sort`; low-stock `⚠` icon has `aria-label="Stok di bawah minimum"`; create modal has a `fieldset` per group | Modal returns focus to `+ Produk baru`; row menu is `aria-haspopup="menu"` | Save errors `role="alert"`; row count `aria-live="polite"` |
| `/produk/[id]` | `main`, `h1` = produk nama, `h2` `Detail`, `h2` `Pergerakan stok` | Ledger `th scope="col"`; `JENIS` pill text is the label (colour is redundant) | Sticky save reachable by `Tab` after the last field | Save success `role="status"`; the "stok tidak bisa diubah" note is tied to the stok display via `aria-describedby` |
| `/stok` | `main`, `h1`, `h2` per section | Two tables, each with `caption`; `⚠` labelled; stat strip is `dl` | Section links are real links | Low-stock count in the `h1` subtitle, not colour-only |
| `/stok/kulakan` | `main`, `h1`, line table with `caption` | qty and modal inputs per row each have `aria-label` incl. produk nama; delete button `aria-label="Hapus Indomie"` | Search → `Enter` adds → focus lands on qty; `Esc` closes the suggestion list only | Running total `aria-live="polite"`; confirm dialog states the kas effect in text |
| `/stok/opname` | `main`, `h1`, table caption | `HASIL HITUNG` input `aria-label="Hasil hitung Aqua 600ml"`; selisih cell text says `selisih kurang 4`, not just `−4` | Tab order follows table rows (input then next row) | Counted/selisih summary `aria-live="polite"`; submit-blocked reason visible text |
| `/kas` | `main`, `h1`, `h2` `Mutasi kas`, aside `Saldo` | Ledger table `th scope="col"`; direction in its own column (`Masuk`/`Keluar` text), not colour-only | Manual entry modal trap; close dialog trap | Saldo `aria-live="polite"` after any write; **money ≥ 7:1** via `ink` / `danger-ink` / `success-ink` only |
| `/kasbon` | `main`, `h1`, tabs `role="tab"` with `aria-controls` | Grouped rows: group header is a `th scope="rowgroup"` spanning the row; all amounts right-aligned | Tab arrow keys; `[Bayar]` opens a modal that returns focus to the same button | Outstanding total `aria-live="polite"`; age colours always paired with the number of days |
| `/kasbon/[id]` | `main`, `h1` = pelanggan nama, `h2` `Riwayat pembayaran`, `h2` `Sisa kasbon` | Payment inputs labelled; sisa preview `aria-describedby` | Payment panel is first after the header (it is the job) | Payment success `role="status"`; over-sisa error `role="alert"` |
| `/laporan` | `main`, `h1`, `h2` per section | Per-day table `th scope="col"`, tfoot `Total` row (`th scope="row"`); bars are `aria-hidden` with the value in text | Range chips are a radio group with arrow keys | Section errors `role="alert"` with a retry button; bar colour never the only signal (value printed) |
| `/pengaturan` | `main`, `h1`, tabs, each panel a `fieldset` with `legend` | Every input has a visible `<label>`; PPN is `role="switch"` with `aria-checked`; hidden percent field is unmounted when off | Save is reachable and announces dirty state via `aria-disabled` + visible copy | Save toast `role="status"`; PIN error `role="alert"` |

Cross-cutting requirements:

1. **44px touch minimum on `/kasir`**: tiles ≥56px, steppers 44×44 on `pointer: coarse` (24×24 with a 44px hit area via padding on fine pointers), chips 44px tall on coarse. No exceptions, including `×` on cart lines.
2. **Modal focus trap + `Esc`**: implemented once in `Modal`; verified on the payment sheet, discount, void, close, kasbon payment, write-off, product create, category manager, manual kas.
3. **`aria-live` for cart total and toasts** only — two live regions total per screen, both `polite` except errors. Nothing else announces, or the counter becomes unusable.
4. **Money contrast ≥ 7:1** everywhere: `#1A1A17` (17.4:1), `#912018` (8.7:1), `#0F5C2C` (8.6:1). `ink-muted` and `ink-subtle` are never applied to a money amount.
5. **Colour is never the only carrier**: status pills carry text, stock warnings carry `⚠` + the count, direction columns spell `Masuk`/`Keluar`, selisih reads `+4`/`−4`/`cocok`.
6. **Reduced motion**: one global `prefers-reduced-motion` rule zeroes transitions/animations; skeletons stop pulsing; sheet opens without translation.
7. **Zoom**: layouts must survive 200% browser zoom at 1280 (effective 640) without horizontal scroll on read-only pages; `/kasir` is exempt and shows the minimum-width notice instead of breaking.
8. **Form errors**: never colour-only, always text under the field, `aria-invalid` + `aria-describedby`, and the first invalid field receives focus on submit.

---

## 10. Design-system alignment

- **Tokens live in `src/app/globals.css`** inside a single `@theme` block, plus a small `@layer base` for the four global rules (tabular numerals, `:focus-visible` outline, reduced motion, `color-scheme: light`). Delete the current `prefers-color-scheme: dark` block and the `Arial, Helvetica, sans-serif` body rule; wire `--font-sans`/`--font-mono` to the existing `next/font` variables. `layout.tsx` needs `lang="id"`, the `bg-bg text-ink font-sans text-sm` classes on `<body>`, and per-route metadata; the font setup stays as-is.
- **No component library.** Every control in §7 is local. No Radix, no shadcn, no headless UI, no chart library, no icon package — the spec allows zero new dependencies and the design does not need one.
- **Icons: one inline SVG set, ~22 symbols, no dependency.** A single `Icon` component with a `name` union and a `Record<name, path>`, 16px default (14/20 variants), `stroke="currentColor"`, `stroke-width="1.5"`, `fill="none"`, `viewBox="0 0 24 24"`, `aria-hidden` by default and `role="img"` + `<title>` when it is the only label. Set: `layout-dashboard`, `shopping-cart`, `receipt`, `package`, `boxes`, `wallet`, `hand-coins`, `chart-bar`, `settings`, `search`, `plus`, `minus`, `x`, `check`, `chevron-down`, `chevron-left`, `chevron-right`, `trash`, `printer`, `panel-left`, `log-out`, `alert-triangle`, `calendar`, `filter`. That is 24 — the ceiling; anything else reuses one of these.
- **Formatting helpers grow once**: `formatRupiah(int) → "Rp 12.500"`, `formatTanggal(date) → "14 Des 2026"`, `formatTanggalWaktu` → `"14 Des 2026 14:32"`, `parseRupiah(str) → int`. One file, used by `Money` and every input. Indonesian month abbreviations: `Jan Feb Mar Apr Mei Jun Jul Agu Sep Okt Nov Des`.
- **Class conventions**: no CSS modules beyond `globals.css`; no `style={{}}` except computed bar widths and sparkline coordinates; no arbitrary value that duplicates a token; no `dark:` variant (light only).
- **Grid/shell is not a component**: `(app)/layout.tsx` holds the sidebar + top bar; `(kasir)/layout.tsx` is the full-bleed grid; `(print)/layout.tsx` is empty except `@page` rules in `globals.css`.

---

## 11. Open questions

Only genuine spec gaps. Each has a default already chosen so implementation is not blocked; the owner can overturn.

1. **`izinkan_stok_minus` toggle — spec self-conflict.** Stories 34 and 95 require a setting; the spec's Comments table says "no override in v1". The schema has the column. **Default: build the toggle in `/pengaturan?tab=stok`, default off.** If v1 truly drops the override, delete the switch and the tile's disabled path stays as-is; nothing else changes. Owner should confirm which reading wins.
2. **`app_settings.kasir_nama` is used but not in the schema table.** The Comments reference it as the single operator label, the Struk prints "Kasir: Andi", and the top-bar user menu needs a name. `/pengaturan?tab=akun` therefore needs a **`Nama kasir`** field. **Default: add that field (one text column).** `/architecture` must add it or drop the label everywhere — the design assumes it exists.
3. **Discount `discount_type` is used but not in the schema table.** The Comments say the sale stores nominal + `discount_type` (`nominal`/`persen`) for display. The register's F4 modal therefore offers a `Nominal | Persen` segmented control. **Default: keep both, convert percent to rupiah once on the server, persist `diskon` as rupiah.** If the column is dropped, the modal loses the segmented control and keeps a rupiah field only.
4. **Kasbon struk content.** A `metode='kasbon'` sale with a down payment must still print a valid struk (story 37). **Default: struk shows `KASBON`, `DP`, and `Sisa`, and the footer line `Sisa kasbon bukan bukti pelunasan`.** Owner may instead want a separate kasbon slip.
5. **Receipt auto-print on reprint.** Story 37 wants print-ready "immediately after the sale"; a reprint from `/transaksi/[id]` opening a print dialog unprompted is hostile. **Default: auto-print only with `?auto=1` (post-sale path); reprint requires one click.** 
6. **Below-1024 behavior.** Discovery says tablet-usable; 1024 is the floor in story 98. **Default: `/kasir` shows a centered "Perbesar jendela ke minimal 1024px" notice; read-only pages remain usable with horizontal scroll.** No mobile layout in v1.
7. **Category color coding.** The reference set color-codes categories; a warung with 12 categories will produce a palette nobody maintains. **Default: 5-tint 2px rail behind an off-by-default constant**, chips stay neutral. If the owner wants colour, it is one constant flip.
8. **Empty-cart `Kosongkan` threshold.** **Default: confirm at ≥5 lines, immediate below.** Trivial, but it is a decision the implementer would otherwise invent.
9. **`no_struk` in the void confirmation.** Story 66 requires a reason and time, not a typed phrase. **Default: typed `no_struk` (friction proportional to rewriting money history).** If it proves too slow at the counter, drop to reason-only.
10. **Sparkline vs bar chart on Dashboard.** **Default: sparkline (28px) for trend plus the two 11px summary figures** — a full axis chart does not fit the density budget and adds a chart dependency.

---

## 12. Handoff

**Next stage:** `/architecture` (stage 4). Three things it must carry:

1. Route groups and the interception layer for the auth guard (`(app)`, `(kasir)`, `(print)`, `(auth)`), since the register lays out differently.
2. The two schema fields this design depends on but the spec's schema table omits: `app_settings.kasir_nama` and `sales.discount_type` (§11 Q2, Q3).
3. The single-actor reality (§3.4): no route is permission-gated, so the security boundary is "authenticated" or "not", and destruction is guarded by confirmation cost, not roles.

**Story coverage** (all 100 stories, grouped; no story is designed twice and none is left without a screen):

| Stories | Screens |
| --- | --- |
| 1–2 | `/setup` |
| 3–7, 9 | `/masuk`, top-bar user menu |
| 8 | `/pengaturan?tab=akun` |
| 10–16 | `/` |
| 17–26 | `/kasir` search, chips, tiles, cart |
| 27–32 | `/kasir` payment sheet |
| 33–34 | `/kasir` tile disabled state, `/pengaturan?tab=stok` |
| 35, 75 | `/kasir` payment sheet (Kasbon mode), `/kasbon/[id]` |
| 36–39 | `/kasir` receipt panel, `/struk/[id]` |
| 40, 98 | `/kasir` full-bleed fixed grid |
| 41–49, 57 | `/produk` |
| 42–46, 50 | `/produk/[id]` |
| 51–52 | `/stok/opname` |
| 53–56 | `/stok/kulakan` |
| 58–59 | `/transaksi` |
| 60–66 | `/transaksi/[id]` |
| 67–74 | `/kas`, dashboard kas panel |
| 76–84 | `/kasbon`, `/kasbon/[id]` |
| 85–91 | `/laporan` |
| 92–96 | `/pengaturan` |
| 97 | `Money`, `formatRupiah` (§10) |
| 99 | `EmptyState` on every list, Indonesian error copy |
| 100 | §8.4 server-confirmed mutations, retry |

---

## Design file (FigCraft)

**File:** `.scratch/toko-pintar-pos/toko-pintar.fig` (34.969 bytes, exported from FigCraft)
**Screenshots:** `.scratch/toko-pintar-pos/shots/01-dashboard.png`, `02-kasir.png`, `03-transaksi.png` (1440×900, 1×)
**Figma import:** skipped by owner decision. This `.fig` is the design record for stage 7; §6 wireframes remain authoritative if a divergence is found.
**Audit:** `design.audit {scope:"page"}` — initial 0, final 54. `high` 17 → 0, `medium` 20 → 1, `low` 89.

### Frames

| Frame | Pages | Content |
| --- | --- | --- |
| `01 Dashboard` | Screens | 216px sidebar (9 nav items, Dashboard active), 48px top bar, 4 StatCards, omzet-7-hari sparkline panel, stok-di-bawah-minimum panel (5 rows), transaksi-terakhir table (6 rows) |
| `02 Kasir` | Screens | Full-bleed 44px header, category chips, search/SKU input, 12 product tiles in a 6-column grid, 340px cart (3 lines with qty steppers, subtotal/diskon/total, sticky pay bar), payment sheet overlay (Tunai active, quick tender, kembalian) |
| `03 Transaksi` | Screens | Sidebar + top bar (Transaksi active), page header, filter toolbar, dense 8-row sales table with status badges, in-card pagination footer |

Reusable parts are components on page `Komponen`: nav item (`State=Default|Active`), stat card, badge (`Tone=Success|Warning|Danger|Neutral|Info`), button (`Kind=Primary|Secondary|Ghost`), product tile, and three table sets (`Jenis=Header|Row`) for the recent/stok/trx column sets. All screen content uses auto layout; only the payment overlay (scrim + sheet) is absolutely positioned.

### Findings fixed

- `color.contrast` (7, high): `--color-subtle` `#909088` is 3.22:1 on white. Darkened to **`#6F6F68`** (5.07:1). §2 still says `#909088`; treat `#6F6F68` as the shipped subtle step.
- `layout.clipped` (10, high): fixed-height rows/panels clipped children; fill/hug sizing corrected on top bar, body, table panels, badge instances.
- `spacing.off-grid` (19, medium): gaps/paddings moved to 4px multiples (2→4, 6→8, 10→12, 14→16). Invisible at 1×.
- Remaining `medium` (1): 9 font sizes in the page scope (11/12/13/14/16/18/20/24/28) — required by §2's type scale, accepted.
- Remaining `low` (89): `radius.off-scale` from the mandated 10px panels / 6px controls, and 4 `color.border-opacity`. Both are design intent.

### Token deviations

| Token | Doc | File | Reason |
| --- | --- | --- | --- |
| `--font-sans` | Geist | Inter | FigCraft has no Geist |
| `--font-mono` | Geist Mono | Liberation Mono | FigCraft has no Geist Mono |
| `--color-subtle` | `#909088` | `#6F6F68` | WCAG AA on white |
| `--color-border-subtle` | `#EDEDE9` | `#EDEDE9` | unchanged |

No FigCraft variables or styles were used; fills are raw hex matching §2. Nothing else in §2 changed.


---

## 13. Amendment 2026-12-14 — member, kirim WA, Bluetooth struk

Overrides §3.1 (nav list gains `Member`), §6.3 (cart header + receipt panel), §6.16 (settings gains a Struk tab value). Reuse existing components; no new component is introduced (count stays 24).

### 13.1 Nav

Sidebar gains one item after `Kasbon`: `Member` (`/member`, icon `users`, no badge). Ten items total, same 34px rows. Design's earlier "exactly 9 items" is superseded.

### 13.2 Kasir — member picker

In the cart column, between the cart header (`3 item · Kosongkan`) and the first line:

```
┌──────────────────────────────────────────────┐
│ Member   [ Tanpa member ▾ ]        + Tambah  │  28px row, 12px label
└──────────────────────────────────────────────┘
```

- Default control: `Select`-style button, 28px, full width of the cart padding, label `Tanpa member` in `ink-muted`.
- Click opens a 320px popover (not a modal): search input 32px autofocused (`Cari nama atau telepon`), then up to 6 rows (nama 13/500, telepon 12 `ink-muted`, right side total belanja 12 tabular), footer row `+ Tambah member baru`. `Esc` closes, `ArrowUp/Down` + `Enter` selects.
- Selected state: row shows nama 13/500 + telepon 12 `ink-muted` + `×` to clear back to `Tanpa member`.
- Inline add: a 400px `Modal` with two `Field`s (Nama required, Telepon optional, `08…` accepted, normalized to `62…` only when building the WA link), submit `Tambah & pilih`. On success the member is selected and the popover closes.
- If a kasbon metode is chosen and no member is selected, the payment sheet blocks submit with inline `Pilih member untuk kasbon` and focuses the member control.
- Member is never required for tunai/qris/transfer/debit.

### 13.3 Receipt panel — three delivery actions

The post-sale panel replaces the cart. Layout top → bottom: `Transaksi berhasil` 16/600, `no_struk` mono 12, total 28, metode + kembalian rows, member row only when present, then a 2×2 action grid at 32px:

| Action | Control | Disabled state |
| --- | --- | --- |
| `Cetak` | secondary, printer icon | never |
| `Bluetooth` | secondary, bluetooth icon | when `!navigator.bluetooth` → tooltip `Browser tidak mendukung Bluetooth` |
| `Kirim WA` | primary-soft, whatsapp icon | no member or no telepon → hint line `Pilih member dengan nomor untuk kirim struk` |
| `Transaksi baru` | primary, `F8` hint | never |

- `Kirim WA` opens `wa.me` in a new tab (`target="_blank" rel="noreferrer"`). Copy inside WhatsApp is the plain struk text, one message, no image.
- `Bluetooth` opens a 400px sheet: printer status line (`Belum terhubung` / `Terhubung: <device>`), a `Hubungkan printer` button, width note from Pengaturan (`58mm`/`80mm`), and `Cetak sekarang`. Pairing is requested per session; the chosen device is remembered in `localStorage['tp.printer']` name only.
- Errors are inline in the sheet, `role="alert"`, with the cause in plain Indonesian: `Bluetooth tidak didukung browser ini`, `Pencarian printer dibatalkan`, `Printer tidak ditemukan`, `Gagal mengirim ke printer`.
- The same three actions appear on `/transaksi/[id]` as a compact action row (28px icon buttons + labels).

### 13.4 `/member` page

```
Member                                    [+ Tambah member]      toolbar: search 240px
─────────────────────────────────────────────────────────────────────────────────────
NAMA            TELEPON        KUNJUNGAN  TOTAL BELANJA   TERAKHIR    STATUS   ⋯
Siti Aminah     0812 3456 7890      12      Rp 1.845.000   14 Des     Aktif    ⋯
Budi            0857 1122 3344       3      Rp   246.000   09 Des     Aktif    ⋯
...
─────────────────────────────────────────────────────────────────────────────────────
1–50 dari 8                                              ‹ 1/1 ›
```

- Dense table at 34px rows, money right-aligned tabular, `Terakhir` as `14 Des`, status pill `Aktif`/`Arsip`.
- Row click → `/transaksi?member=<id>`; row actions `Edit`, `Arsipkan` (plain confirm), `Lihat transaksi`.
- Add/edit is a 440px `Modal` (Nama, Telepon, Catatan). No delete: archive only, history stays.
- Empty: `Belum ada member` + hint `Member ditambahkan dari kasir atau dari sini.`
- Search is server-side (`?q=`), 50 rows/page, no client filtering.

### 13.5 Pengaturan — Struk tab

Add `Lebar struk` segmented `58mm / 80mm` (default 80mm) and keep `Footer struk`. The Bluetooth sheet and ESC/POS both read this value.

### 13.6 Copy corrections

Every `INV-` in this document is stale. The sale number is `TP-YYYYMMDD-NNNN` (mono, 12px). Void confirmation, receipt, and tables all use `TP-`.
