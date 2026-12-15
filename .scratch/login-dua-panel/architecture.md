# Architecture — login dua panel

Tanggal: 2026-12-15 · Masukan: `spec.md`, `design.md`

## Ringkasan

Perubahan presentasi murni. Tidak ada perubahan skema, query, server action,
cookie, atau aturan otorisasi. Batas keamanan tetap: `login()` di
`src/app/actions/auth.ts` + `src/lib/auth.ts` (ADR 0006).

## Modul

| File | Peran |
| --- | --- |
| `src/app/(auth)/layout.tsx` | landmark `<main>` full-bleed; tidak lagi membatasi lebar 360px |
| `src/app/(auth)/masuk/page.tsx` | guard sesi/setup (tidak berubah) + shell dua panel dan panel merek |
| `src/app/(auth)/masuk/login-form.tsx` | kartu formulir; tambah state `showPassword`, toggle, salin tetap |
| `marketing/flyer.html` | sumber flyer statis, gambar relatif ke `shots/` |
| `scripts` sementara / `.tmp-flyer-shots.mjs` | render screenshot + flyer via `puppeteer-core` yang sudah ada |

Tidak ada modul baru di `src/lib` atau komponen UI baru; `Button`, `Field`,
`Input` dipakai ulang.

## Alur data

`MasukPage` (server) membaca `getSession()` dan `getSettings()`, lalu merender
shell + `LoginForm` (client). `LoginForm` tetap memanggil `login({ email,
password, next })`; respons `{ ok, error, code }` tidak berubah. Toggle sandi
hanya mengubah atribut `type` input.

## Keputusan yang tidak reversibel

Tidak ada. Tidak perlu ADR baru. Keputusan visual (panel indigo, toggle teks)
dapat diubah tanpa migrasi.

## Keamanan & aksesibilitas

- Tidak ada data sensitif baru di klien; email/kata sandi tidak pernah
  dilog/dipersist selain perilaku lama.
- `next` tetap divalidasi hanya path internal (`startsWith("/") && !startsWith("//")`).
- Markup panel merek statis; tidak ada `dangerouslySetInnerHTML`.
