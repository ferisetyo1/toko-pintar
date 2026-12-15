# 02 — Flyer Toko Pintar + screenshot terbaru

**Status:** done
**Blocked by:** 01
**Files owned:** `marketing/flyer.html`, `marketing/flyer-toko-pintar.png`,
`marketing/shots/**`

## Goal

Flyer 640×960 (render 2× = 1280×1920) bergaya referensi `Absensi HR` untuk Toko
Pintar, memakai screenshot asli aplikasi (dashboard desktop, kasir mobile,
transaksi/laporan) dan palet indigo aplikasi.

## Acceptance

1. `marketing/flyer.html` mandiri, gambar dari `marketing/shots/`.
2. PNG `marketing/flyer-toko-pintar.png` 1280×1920, teks tidak terpotong,
   screenshot tidak terdistorsi, tidak ada scrollbar.
3. Isi: logo + nama, headline, paragraf, pil fitur, kartu dasbor + checklist,
   lima kartu keunggulan, CTA dengan URL aplikasi + akun demo, kaki versi.
4. Screenshot login desktop/mobile terbaru ikut diambil ke `marketing/shots/`.

## Tests

- Render Puppeteer + buka PNG hasil; cek dimensi dengan membaca header PNG.
