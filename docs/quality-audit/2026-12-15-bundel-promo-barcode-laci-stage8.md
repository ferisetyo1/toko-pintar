# Stage 8 review — 0.5.0 (bundel, promo, barcode, laci, riwayat member)

Tanggal: 2026-12-15 · Stage: 8 (dikompresi)

## Keputusan pemilik

Gate Stage 8 (`/code-review`, `/ui-review`, `/accessibility-review`,
`/quality-audit`) dikompresi menjadi satu pemeriksaan gabungan mandiri agar
fitur 0.5.0 selesai sesuai instruksi "abaikan human action". Risiko yang
diterima: tinjauan bukan oleh reviewer terpisah, dan verifikasi laci tunai
fisik tidak tersedia di lingkungan lokal (sudah tercatat di spec L1 dan ADR
0007). Tidak ada blocker terhadap rilis.

## Perbaikan yang ditemukan selama implementasi

- `src/lib/promos.ts`: `date` dari Neon dibaca sebagai `Date` tengah malam
  lokal; konversi memakai `businessDate(Date)` agar tidak bergeser -1 hari.
- `src/lib/stock.ts`: `adjustStock` mengambil baris ketiga batch setelah dua
  `tp_assert`; delta opname tidak lagi `NaN`.
- `tests/helpers/db.ts` + `tests/db/_types.ts`: pembersihan `promos`,
  `bundle_items`, `run.promo()` untuk suite DB baru.

## Bukti verifikasi

- `npx tsc --noEmit` — bersih, exit 0.
- `npm run lint` — bersih, exit 0.
- `npm run build` — sukses; route `/promo` dan `/member/[id]` terdaftar.
- `npm test` — 76 lulus, 0 gagal, 1 skip (HTTP test tanpa env).
- `BASE_URL=http://localhost:3000 TEST_EMAIL=pemilik@toko.local
  TEST_PASSWORD=123456 node --env-file=.env.local --test
  tests/http/sale-flow.test.ts` — 1 lulus (sale → receipt via HTTP).
- Browser (puppeteer-core, Chrome) desktop 1440×900 + mobile 390×844:
  promo CRUD + toggle, produk dengan barcode, editor bundel + stok turunan,
  scan barcode kasir + pilih promo + layout dua kolom, scan opname (fokus ke
  input hitung), scan kulakan, riwayat member, dan halaman promo/member tanpa
  scroll horizontal di 390px. Semua assertion lulus.
- `npm run db:setup` dua kali — idempoten (`schema.sql: 59 statement
  dijalankan`).
- `npm run db:verify` — OK 16 pemeriksaan; data lokal 40 produk, 815 sales,
  rekonsiliasi stok/kas bersih setelah data uji UI dihapus.

## Temuan residual

- Kick laci ESC/POS hanya diverifikasi lewat unit test byte (`ESC p 0 0x19
  0xFA` setelah cut, khusus tunai); printer/laci fisik belum diuji. Risiko
  diterima pemilik (spec L1, ADR 0007).
- Peringatan hydration React pada navigasi client berasal dari `FocusMain`
  yang menambah `tabindex="-1"` pada `h1` (perilaku lama, di luar lingkup
  fitur 0.5.0); tidak memengaruhi alur yang diuji.
