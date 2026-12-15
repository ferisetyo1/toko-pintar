# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/id/1.1.0/). Versi mengikuti
`package.json`; tanggal memakai zona bisnis Asia/Jakarta.

## [0.5.0] — 2026-12-15

Bundel produk, promo, scan barcode, kick laci tunai, dan riwayat member.

### Ditambahkan

- **Bundel produk** — produk bundel dengan komponen dan qty; stok bundel
  dihitung `min(floor(stok komponen / qty))`, bukan ledger sendiri. Penjualan
  mengurangi stok komponen, void memulihkannya dari pergerakan penjualan asal.
  Bundel dikecualikan dari opname, kulakan, dan daftar stok minimum.
- **Promo** — halaman `/promo` (pemilik/admin): promo persen atau nominal,
  minimal belanja setelah diskon manual, khusus member, periode tanggal, dan
  aktif/nonaktif. Satu promo per transaksi; server memvalidasi ulang dan
  menyimpan snapshot nama/diskon di struk dan transaksi. Area peran `promo`.
- **Barcode** — barcode opsional per produk (maks. 40 karakter, unik di antara
  produk aktif). Scan keyboard-wedge di kasir (Enter memprioritaskan kecocokan
  persis), opname (fokus ke input hitung), kulakan, dan form produk.
- **Kick laci tunai** — perintah ESC/POS `ESC p 0 0x19 0xFA` ditambahkan
  setelah potong kertas khusus pembayaran tunai.
- **Riwayat member** — `/member/[id]` menampilkan profil, ringkasan, dan
  riwayat transaksi termasuk void; baris tabel member menaut ke halaman ini.
- **Test & migrasi** — `tests/db/catalog.test.ts` dan `tests/db/promos.test.ts`;
  skema idempoten menambah tabel `promos`, `bundle_items`, kolom barcode/bundel
  dan promo di `sales`; `db:setup`/`db:verify` diperbarui.

### Diubah

- Total penjualan: `subtotal − diskon − promo_diskon + ppn_nominal`;
  `sales_total_check` dan `sales_diskon_check` menjaga konsistensi.
- Struk menampilkan baris promo; detail transaksi menampilkan info promo.
- Tabel produk menampilkan kolom/penanda barcode dan bundel; menyaring produk
  aktif berdasarkan barcode.

### Diperbaiki

- Konversi tanggal promo dari Neon memakai `businessDate()` agar periode tidak
  bergeser satu hari.

## [0.4.0] — 2026-12-15

Halaman masuk dua panel dan flyer pemasaran.

### Ditambahkan

- **Demo E2E MP4/GIF** — `marketing/e2e-demo.mp4` dan `e2e-demo.gif`
  (login dua panel → dashboard → kasir → pembayaran tunai & kembalian →
  laporan), direkam `tests/ui/e2e-demo.mjs`; berhenti sebelum menyimpan
  transaksi agar data tidak berubah.
- **Manual book PDF** — `docs/manual/toko-pintar-manual.pdf` (13 halaman A4,
  sumber `toko-pintar-manual.html`, render `tests/ui/render-manual.mjs`):
  masuk, peran, kasir, produk/stok, transaksi/kas, kasbon/member, laporan,
  pengaturan, pintasan, troubleshooting, dan akun uji coba.
- **Akun uji coba** — `tests/ui/create-test-users.mjs` membuat/menyegarkan
  `pemilik.uji@toko.local`, `admin.uji@toko.local`, `kasir.demo@toko.local`.
- **Login dua panel responsif** — `/masuk` menampilkan panel merek indigo
  (logo, headline, tiga fitur inti) di samping kartu formulir pada desktop
  (≥1024px); di mobile panel merek menjadi header ringkas dan kartu formulir
  menumpuk di atasnya. Nama toko dari pengaturan tampil di kartu.
- **Tampilkan/sembunyikan kata sandi** — tombol teks dengan `aria-pressed` dan
  `aria-controls`; fokus tidak berpindah, label berganti
  `Tampilkan`/`Sembunyikan`.
- **Flyer Toko Pintar** — `marketing/flyer.html` (640×960) dan hasil render
  2× `marketing/flyer-toko-pintar.png`, memakai screenshot asli aplikasi.
- **Pemeriksaan UI manual** — `tests/ui/login-check.mjs` (viewport 1440/1024/
  390/320, toggle, validasi) dan `tests/ui/marketing-shots.mjs` (screenshot +
  render flyer).

### Diubah

- `(auth)/layout.tsx` menjadi landmark `<main>` penuh; batas lebar 360px
  dipindah ke kartu formulir (`max-w-[440px]`).
- Input email/kata sandi dan tombol Masuk memakai tinggi 44px (target sentuh).
- Validasi, error, throttle 5 menit, `next`, dan aturan sesi/setup tidak
  berubah.

## [0.3.0] — 2026-12-15

Login email + kata sandi dan tampilan responsif di HP.

### Ditambahkan

- **Login email + kata sandi** — pengguna aktif punya `email` unik dan
  `password_hash` scrypt; layar masuk tidak lagi memakai keypad PIN (ADR 0006).
- **Kelola pengguna dengan email** — tambah/ubah pengguna memuat email; reset
  PIN menjadi reset kata sandi; pemilik bisa mengganti email di Pengaturan.
- **Ubah kata sandi sendiri** — `/pengaturan?tab=akun` meminta kata sandi lama.
- **Responsif mobile** — sidebar menjadi drawer dengan tombol menu di top bar
  (≥1024px tetap seperti semula), konten memakai gutter 16px, grid dashboard,
  laporan, pengaturan, produk, dan kasir menumpuk/scroll horizontal tanpa
  memotong halaman.

### Diubah

- Migrasi idempoten `db/schema.sql`: hash PIN lama menjadi kata sandi, email
  sementara `<nama>@toko.local` diisi untuk baris lama (`pemilik@toko.local`
  untuk pemilik lama); `pin_hash`/`pin_index` dihapus dari `users`.
- `db:verify` memeriksa email ganda, bukan `pin_index` ganda.
- `src/lib/pin.ts` → `src/lib/password.ts`; keypad PIN dihapus.

### Catatan

- Setelah migrasi, kata sandi pemilik lama adalah PIN lamanya. Ganti email dan
  kata sandi di Pengaturan → Akun.

## [0.2.0] — 2026-12-15

Peran pengguna dan penyegaran tampilan.

### Ditambahkan

- **Pengguna berperan** — tabel `users` (pemilik/admin/kasir), login PIN per
  orang lewat indeks HMAC, sesi membawa `uid` dan peran dibaca ulang setiap
  request (ADR 0005, menggantikan ADR 0002).
- **Kelola pengguna** — `/pengaturan?tab=pengguna` (pemilik): tambah, ubah
  nama/peran, reset PIN, arsipkan/pulihkan. Minimal satu pemilik aktif, tidak
  bisa mengarsipkan diri sendiri, PIN dan nama unik antar pengguna aktif.
- **Penegakan di server** — nav difilter per peran; halaman terlarang dialihkan
  ke `/kasir?ditolak=1` (kasir) atau `/` (admin); action terlarang mengembalikan
  `TIDAK_BERHAK` tanpa menulis apa pun.
- **Tampilan baru** — palet netral dingin + indigo `#4f46e5`, sidebar putih
  264px tanpa ikon dengan pil aktif, baris pengguna 64px, kolom konten 1040px,
  kartu radius 12, tombol radius 10, chip pil, tabel header 11px uppercase,
  angka statistik 30px.
- **Migrasi 0.1.0** — `npm run db:setup` membuat pengguna `pemilik` dari PIN
  lama; indeks PIN diisi saat login pertama berhasil.

### Diubah

- Meja kasir dan struk mengikuti token baru tanpa mengubah alur cetak,
  Bluetooth, atau `wa.me`; `/kasir` menampilkan pesan bila peran ditolak.
- `npm run db:reset` kini juga mempertahankan `users`, bukan hanya
  `app_settings`.

### Catatan

- PIN tetap kredensial lemah: throttle 5 percobaan / 5 menit per IP berlaku.
- `app_settings.pin_hash` dipertahankan sebagai sumber migrasi, tidak lagi
  dibaca untuk login setelah `users` terisi.



## [0.1.0] — 2026-12-14

Rilis pertama: POS + pembukuan warung, satu toko per instalasi.

### Ditambahkan

- **Kasir** — katalog dengan pencarian/scan, keranjang, diskon nominal atau
  persen, PPN opsional, lima metode bayar (tunai, QRIS, transfer, debit,
  kasbon), uang pas dan pecahan cepat, kembalian, struk langsung.
- **Member opsional di setiap transaksi** — pelanggan bisa dipilih untuk metode
  apa pun, bukan hanya kasbon; struk lalu memuat nama dan nomor member.
- **Struk** — cetak browser (`/struk/<id>`), cetak thermal lewat Web Bluetooth
  (ESC/POS, 58/80 mm), dan kirim WhatsApp lewat `wa.me` bila member punya nomor.
- **Produk** — CRUD, SKU unik, kategori yang bisa diurutkan, arsip dan pulihkan.
- **Stok** — ledger append-only: opname (`koreksi`), kulakan (`masuk`, sekaligus
  memperbarui harga modal dan mencatat kas keluar), riwayat mutasi, stok minimum,
  rekonsiliasi cache vs ledger, dan opsi izinkan stok minus.
- **Transaksi** — daftar dengan filter tanggal/metode/status, detail, dan void
  yang mengembalikan stok serta uang tunai ke kas.
- **Kas** — kas masuk/keluar manual, saldo berjalan, dan tutup buku harian
  (satu penutupan per tanggal).
- **Kasbon** — catat utang tanpa memindahkan kas, pembayaran sebagian, pelunasan,
  dan hapus buku.
- **Laporan** — rentang tanggal, omzet/HPP/laba per hari, produk terlaris,
  per metode bayar, arus kas, dan piutang.
- **Dashboard** — omzet, transaksi, laba, kasbon terbuka, tren tujuh hari, stok
  menipis, dan transaksi terakhir.
- **Pengaturan** — profil toko, PPN, lebar struk, footer struk, izinkan stok
  minus, dan ganti PIN.
- **Auth** — PIN 4–6 digit (scrypt), cookie sesi HMAC 12 jam, throttle 5 gagal
  per 5 menit, `/setup` sekali pakai.
- **Data contoh** — `npm run db:seed` mengisi 40 produk, 8 member, dan ~800
  transaksi agar setiap layar punya isi.

### Catatan teknis

- Next.js 16 App Router, React 19, Tailwind v4, PostgreSQL (Neon) tanpa ORM.
- Uang selalu integer rupiah; semua penulisan multi-tabel memakai satu batch
  atomik; stok dijaga `where stok >= qty` kecuali mode stok minus.
- `npm run test` menjalankan 53 test: 19 kalkulasi murni dan 34 test DB yang
  membersihkan barisnya sendiri (driver HTTP Neon tidak mendukung rollback).
