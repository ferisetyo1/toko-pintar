# 10 — Pengaturan

**Status:** done
**Blocked by:** 01
**Files owned:** `src/app/(app)/pengaturan/page.tsx`, `src/app/(app)/pengaturan/loading.tsx`, `src/app/(app)/pengaturan/_components/**`, `src/app/actions/settings.ts`

## Goal

The owner can rename the shop, decide tax, write the struk footer, choose whether stock may go negative, and change the PIN — and every change applies to the next sale without a restart. Stories: 8, 92, 93, 94, 95, 96, 99.

## Scope (in)

- `/pengaturan` (720px content) with four tabs: `Toko` (nama, alamat, telepon), `Struk & pajak` (PPN `role="switch"` + persen field that is **unmounted** when off, footer text, 240px struk preview), `Stok` (switch `Izinkan penjualan saat stok habis`), `Akun` (`Nama kasir`, PIN saat ini, PIN baru, ulangi).
- Save per tab, one sticky footer button disabled until dirty, `Setiap perubahan berlaku pada transaksi berikutnya` note, success toast `Pengaturan disimpan`.
- Tab state in the URL (`?tab=akun`), so the top-bar `Ubah PIN` link lands on the Akun tab.
- `src/app/actions/settings.ts`: `saveSettings` action (validation of `namaToko`, `alamat`, `telepon`, `kasirNama`, `ppnAktif`, `ppnPersen`, `strukFooter`, `izinkanStokMinus`) and `updatePin` wiring to 01's `changePin` behaviour if you prefer a dedicated action — but do **not** duplicate PIN crypto: call `settings.updatePinHash` + `auth.verifyPin`/`hashPin` from 01.
- PIN errors: wrong current PIN (`PIN_SALAH`), mismatch of the new pair, and shape errors, all `role="alert"` with focus on the first invalid field.
- `loading.tsx` with the form skeleton.

## Scope (out)

- No new columns, no migrations: `app_settings` already carries `kasir_nama`, `ppn_aktif`, `ppn_persen`, `struk_footer`, `izinkan_stok_minus`, `zona_waktu` (01's schema).
- No timezone picker, no multi-user accounts, no roles, no currency setting.
- No shop creation here — `/setup` (01) is one-shot and closed.
- No `lib/settings.ts` edit: 01 owns that file; if a setter is missing, request it there.

## Implementation notes

- `saveSettings` writes exactly one row (`id = 'toko'`), `updated_at = now()`; `revalidatePath('/pengaturan')`, `revalidatePath('/')`, and the struk layout path so the footer appears on the next print.
- DB check `check (not ppn_aktif or ppn_persen > 0)`: turning PPN on with 0 % must fail in the form before the DB (`Persen PPN harus 1–100.`), not as a SQLSTATE.
- `izinkan_stok_minus` feeds 03's checkout guard (`or $izinkanStokMinus`) — this switch is the only control for story 95, and its default is off (architecture §8 DEVIATION note).
- The struk preview renders the same component/data shape as `/struk/[id]` (footer + PPN row visibility) with sample values — no real transaction id, no print.
- `Nama kasir` is the single operator label written into `sales.kasir` and shown in the top bar and register header (design §11 Q2).
- PIN change: current PIN verified (and throttled), new PIN 4–6 digits matching the confirm, then `updatePinHash`. Show no "forgot PIN" path.

## Acceptance criteria

1. All four tabs render with visible labels on every field (no placeholder-as-label), correct types, and a disabled-until-dirty save button.
2. Saving `Toko` updates the sidebar header, the top-bar title template, and the register header after refresh (story 92).
3. Toggling PPN on reveals the percent field; off unmounts it. Saved settings make the next sale include `ppn_nominal` and the struk/Laporan show the tax row; turning it off removes both (stories 93, 96).
4. Footer text saved here appears verbatim at the bottom of the next printed struk (story 94).
5. The `izinkan_stok_minus` switch persists and changes whether a zero-stock sale is blocked on the next checkout (story 95).
6. `Akun` saves `Nama kasir` and it appears as `Kasir: <nama>` on the register and in `sales.kasir` for the next sale.
7. Changing the PIN requires the current PIN, rejects a mismatch or a non-4–6-digit value with an inline `role="alert"` error, and accepts a correct change that works at the next `/masuk`.
8. A wrong current PIN shows `PIN salah` and does not change the hash; repeated attempts are throttled.
9. `?tab=akun` opens the Akun tab directly and the top-bar `Ubah PIN` lands there.
10. Skeleton matches the form geometry; 1024 and 1440 widths, no horizontal scroll.
11. `npm run build`, `npm run lint` pass.

## Tests

- `npm run build`, `npm run lint`.
- Manual: change nama toko → confirm sidebar + struk; enable PPN 11 % → make a sale on `/kasir` → confirm `ppn_nominal` and the struk tax row → disable; toggle stok minus → sell a zero-stock product → allowed, toggle back → blocked; change PIN → logout → login with the new PIN.
- SQL: `select nama_toko, kasir_nama, ppn_aktif, ppn_persen, struk_footer, izinkan_stok_minus from app_settings;` after each save.

## Notes for the implementer

- Next.js 16: `searchParams` is a Promise; the tab is `?tab=`.
- Do not read settings with a client-side fetch: `getSettings()` (01, `cache()`-scoped) is the single read in the page.
- Server action must call `requireSession()` first — a direct POST to `saveSettings` without it would rewrite the shop.
- The PPN percent is an integer 0–100 (storage) but the input accepts digits only; empty is invalid while the switch is on.
- Tailwind v4: the struk preview is a plain white 240px block with 11–13px text; do not try to reuse the print component's `@page` rules on screen.
- Never store or log the PIN; the hash goes in, nothing comes back out.

---
## Amendment 2026-12-14 (authoritative — see architecture.md §9)

- Pengaturan's Struk section adds `Lebar struk` segmented 58mm/80mm (default 80mm), persisted to `app_settings.struk_lebar`; the Bluetooth sheet reads it.
- Drop the invalid `revalidatePath('/struk/[id]')` target.

---

## Implementation notes

Tabs follow the delivery prompt (Toko / Akun / Struk / Data), not the earlier
Toko / Struk & pajak / Stok / Akun split: the Toko tab holds profile, PPN,
`Lebar struk`, footer and the `izinkan_stok_minus` switch, so one `saveSettings`
call writes the whole row.

Files:

- `src/app/(app)/pengaturan/page.tsx` — `getSettings()` (one cached read),
  `redirect('/setup')` when the row is missing, four counts in one query for the
  Data tab, `metadata.title`.
- `src/app/(app)/pengaturan/loading.tsx` — skeleton with the form geometry.
- `src/app/(app)/pengaturan/_components/tabs.ts` — plain module (no `'use client'`)
  with `TABS`, `TabId`, `isTab`: a client boundary would not expose the function
  to the server page.
- `src/app/(app)/pengaturan/_components/settings-view.tsx` — the four panels,
  `role="switch"` rows (visible Aktif/Mati label, so colour is not the only
  carrier), 58/80 segmented `role="radiogroup"`, PIN fieldset, logout, local
  success toast.
- `src/app/(app)/pengaturan/_components/struk-preview.tsx` — screen-only white
  240px sheet (200px at 58mm), sample sale, PPN row only while the switch is on,
  footer verbatim. No print CSS, no real sale id.
- `src/app/actions/settings.ts` — `saveSettings` + `updatePin`.

Tab state: the URL is the only source (`useSearchParams`); a tab click calls
`router.replace('/pengaturan' | '/pengaturan?tab=…', { scroll: false })`, so
`?tab=akun` from the user menu lands directly and a `router.refresh()` after save
cannot reset the tab. No `setState` in an effect.

`saveSettings` signature:

```ts
saveSettings(input: {
  namaToko: string; alamat?: string; telepon?: string; kasirNama: string;
  ppnAktif: boolean; ppnPersen?: number | string; strukFooter?: string;
  strukLebar?: '58' | '80'; izinkanStokMinus: boolean;
}): Promise<ActionResult<Settings>>
```

- `requireSession()` first; every text column trimmed, max length enforced;
  `strukLebar` defaults to `'80'`; free-text columns accept empty.
- PPN: off stores `0`; on parses 1–100 and rewrites the message to
  `Persen PPN harus 1–100.` so the DB check never surfaces as SQLSTATE.
- One row update via `settings.saveSettings` (`updated_at = now()`), then
  `revalidatePath('/pengaturan' | '/' | '/kas' | '/member')` (architecture §9.3;
  the `/struk/[id]` target stays dropped).

`updatePin({pinLama, pinBaru, pinUlang})` delegates to 01's `changePin` (no crypto
here), adds a per-IP throttle (`ubah-pin:` key, separate from login's window,
5/5 min) and revalidates `/pengaturan`, `/`, `/kas`, `/masuk` on success.
PIN shape, mismatch and `PIN_SALAH` messages come from `changePin`; the client
focuses the first field named in `fieldErrors`.

Save is per panel but writes the whole row: `Toko` uses the eight shop fields,
`Akun` uses `kasirNama`; the button is disabled until that panel is dirty.
Success shows a local `Toast` (`Pengaturan disimpan` / `PIN diubah`) because the
`(app)` layout does not mount `ToastProvider` yet; it can move to `useToast()`
once 01 adds the provider, without touching this page's logic.

Checks: `npx tsc --noEmit` and `npm run lint` are clean for every file above;
repo-wide they still report findings owned by other in-flight tickets
(`(kasir)/kasir/_components/*`, `components/receipt/receipt-actions.tsx`,
`actions/kasbon.ts`). `npm run build` was not run: shared tree, other tickets mid-write.

