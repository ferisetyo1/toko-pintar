# 01 — Halaman masuk dua panel responsif

**Status:** done
**Blocked by:** —
**Files owned:** `src/app/(auth)/layout.tsx`, `src/app/(auth)/masuk/page.tsx`,
`src/app/(auth)/masuk/login-form.tsx`

## Goal

`/masuk` sesuai `design.md` §3–§5: panel merek indigo + kartu formulir di
desktop, header indigo ringkas + kartu di mobile, toggle tampilkan/sembunyikan
kata sandi, semua perilaku login lama tetap.

## Acceptance

1. 1440/1280/1024px: dua kolom, tanpa scroll horizontal, kartu di tengah vertikal.
2. 390/320px: header indigo, kartu formulir terlihat tanpa scroll horizontal,
   target sentuh 44px, tidak ada teks terpotong.
3. Toggle sandi mengubah `type`, label, dan `aria-pressed`; fokus tidak pindah.
4. Validasi, error, pending, throttle + hitung mundur, dan redirect tetap bekerja.
5. Satu `<main>`, satu `<h1>`, kontras ≥4.5:1 untuk teks body.
6. `npm run lint`, `npm run build`, `npm test` hijau.

## Tests

- Puppeteer: viewport 1440×900, 1024×768, 390×844, 320×568; cek
  `scrollWidth <= innerWidth`, toggle sandi, submit kosong menampilkan error.
- HTTP: `GET /masuk` (tanpa sesi) 200 dan memuat `Masuk ke toko Anda`.
- `npm run lint`, `npm run build`, `npm test`.
