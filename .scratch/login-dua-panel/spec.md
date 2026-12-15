# Spec — login-dua-panel

**Status:** ready-for-agent
**Source:** `.scratch/login-dua-panel/discovery.md`

## Problem Statement

Halaman `/masuk` hanya satu kartu sempit di tengah layar lebar: tidak memperlihatkan
identitas Toko Pintar, sulit memeriksa salah ketik kata sandi, dan belum ada flyer
promosi yang layak dibagikan.

## Solution

Halaman masuk dua panel: panel indigo berisi merek, headline, dan tiga fitur inti
di desktop; header indigo ringkas di mobile dengan kartu formulir yang sama. Form
mendapat tombol tampilkan/sembunyikan kata sandi. Flyer 640×960 gaya referensi
`Absensi HR` dibuat dari screenshot asli aplikasi.

## User Stories

- **L1 — Sebagai pengguna, saya melihat identitas toko saat membuka `/masuk`.**
  - Desktop (≥1024px): panel indigo di kiri, panel formulir di kanan, tanpa
    scroll horizontal di 1024/1280/1440.
  - Mobile (<1024px): header indigo ringkas (logo, nama toko, tagline, headline
    pendek), kartu formulir di bawahnya; lebar 320px tetap tidak memotong isi.
- **L2 — Sebagai pengguna, saya bisa memeriksa kata sandi sebelum mengirim.**
  - Tombol teks `Tampilkan` mengubah input menjadi `type="text"` dan labelnya
    menjadi `Sembunyikan`; `aria-pressed` mengikuti keadaan; fokus tidak pindah.
- **L3 — Semua perilaku login lama tetap berlaku.**
  - Validasi email/kata sandi, fokus ke field salah, pesan error `role="alert"`,
    throttle 5 menit dengan hitung mundur, tombol disabled saat pending/locked,
    `next` tetap dihormati, sesi aktif dialihkan, toko belum setup ke `/setup`.
- **L4 — Aksesibilitas tidak turun.**
  - Satu `<main>`, satu `<h1>`, label terhubung (`htmlFor`/`id`), kontras teks
    memenuhi 4.5:1, fokus terlihat, target sentuh 44px di perangkat kasar.
- **L5 — Sebagai pemilik, saya punya flyer Toko Pintar 640×960 (2× = 1280×1920).**
  - Memuat logo, headline, mockup dashboard desktop + kasir mobile, tiga fitur,
    lima kartu keunggulan, CTA berisi URL aplikasi, dan kaki dengan kredit versi.
  - Sumber ada di `marketing/flyer.html`, hasil di `marketing/flyer-toko-pintar.png`.

## Implementation Decisions

- `(auth)/layout.tsx` menjadi `<main className="min-h-dvh bg-bg">`; tata letak dua
  panel ada di `src/app/(auth)/masuk/page.tsx` (server) dengan markup panel merek.
- `LoginForm` hanya menerima `shopName` dan `next`; tambah state `showPassword`.
  Tidak ada perubahan pada `login()` atau `src/lib/auth.ts`.
- Panel kiri memakai token (`bg-primary`, `text-ink-inverse`, `bg-primary-hover`
  untuk lingkaran dekoratif) dan `aria-hidden` untuk dekorasi. Ikon centang
  memakai SVG inline dekoratif, bukan emoji.
- Semua teks mengikuti `GLOSSARY.md`: toko, kasir, stok, laporan, kasbon.
- Flyer adalah HTML mandiri (tanpa dependensi baru) berisi gambar dari
  `marketing/shots/`; dirender lewat `puppeteer-core` yang sudah terpasang.

## Testing Decisions

- Tidak ada logika bisnis baru; suite yang ada (`npm test`) tetap hijau.
- Seam verifikasi: HTTP `/masuk` (status 200, landmark & label) dan build/lint.
- Verifikasi visual: Puppeteer pada 1440×900, 1024×768, 390×844, 320×568 +
  interaksi toggle sandi, error validasi, dan state throttle (klik salah 5×).
- Flyer diverifikasi dengan membuka PNG hasil render.

## Out of Scope

Sama dengan discovery: reset kata sandi mandiri, 2FA, perubahan `/setup`, halaman
aplikasi lain, dan multi-bahasa.

## Further Notes

- Kontrak lifecycle: stage 6 (audit spec) dan stage 8 (review) dijalankan dan
  dicatat di `docs/quality-audit/`.
