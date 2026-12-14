# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/id/1.1.0/). Versi mengikuti
`package.json`; tanggal memakai zona bisnis Asia/Jakarta.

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
