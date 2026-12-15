# Toko Pintar

POS + pembukuan untuk warung: kasir cepat, stok yang bisa diaudit, kas laci yang selalu cocok, kasbon pelanggan, dan laporan harian. Satu toko, beberapa pengguna berperan (pemilik, admin, kasir), dipakai dari browser HP atau laptop.

## Fitur

- **Kasir** — grid produk, keranjang, scan barcode keyboard-wedge, produk bundel, diskon, promo, PPN opsional, tunai/QRIS/transfer/debit/kasbon, kembalian otomatis, member opsional.
- **Struk** — cetak browser 58/80mm, printer thermal Bluetooth (ESC/POS via Web Bluetooth, kick laci saat tunai), atau kirim teks struk ke WhatsApp lewat `wa.me`.
- **Produk & bundel** — produk dengan SKU/barcode unik, atau bundel yang stoknya dihitung dari stok komponen (`min(floor(stok/qty))`); penjualan/void bundel mengurangi/memulihkan stok komponen.
- **Promo** — kelola promo persen/nominal, minimal belanja, khusus member, dan periode tanggal; satu promo per transaksi dengan validasi server.
- **Stok** — ledger pergerakan append-only, stok opname, kulakan (keduanya bisa scan barcode), peringatan stok minimum, nilai stok (modal & jual).
- **Transaksi** — cari/filter, detail dengan HPP beku saat transaksi dan info promo, void yang mengembalikan stok dan kas.
- **Kas** — buku kas = isi laci (bukan omzet). Catat masuk/keluar, tutup buku harian dengan selisih.
- **Kasbon** — piutang pelanggan, cicilan, jatuh tempo, hapus tagih.
- **Member** — direktori pelanggan dengan kunjungan, total belanja, dan transaksi terakhir; klik baris untuk riwayat transaksi member.
- **Laporan** — omzet, HPP, laba, top produk, split metode bayar, piutang dihapuskan, saldo kas.
- **Pengaturan** — identitas toko, akun (email & kata sandi), lebar struk, footer struk, PPN, izin stok minus.
- **Masuk** — halaman login dua panel (merek + formulir) yang responsif; flyer pemasaran di `marketing/flyer.html`.

## Stack

Next.js 16.5 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Neon Postgres lewat `@neondatabase/serverless` (SQL langsung, tanpa ORM) · auth email + kata sandi (scrypt) + cookie HMAC.

## Menjalankan lokal

```bash
npm install
cp .env.example .env.local        # isi DATABASE_URL + AUTH_SECRET
npm run db:setup -- --seed        # skema + data contoh 30 hari
npm run dev
```

Buka `http://localhost:3000` → `/setup` untuk membuat toko, email, dan kata sandi pemilik.

### Peran

Login memakai **email + kata sandi**. Setiap pengguna aktif punya email unik
(tidak peka huruf besar/kecil) dan kata sandi yang di-hash dengan scrypt. Tidak
ada PIN bersama; staf masuk dengan akunnya masing-masing.

| Area | pemilik | admin | kasir |
| --- | :---: | :---: | :---: |
| Kasir, transaksi (lihat), produk (lihat), stok (lihat) | ✓ | ✓ | ✓ |
| Kasbon, member | ✓ | ✓ | ✓ |
| Dashboard, void, tulis produk, kulakan/opname, kas, laporan | ✓ | ✓ | — |
| Promo (lihat & kelola) | ✓ | ✓ | — |
| Pengaturan toko/struk, kelola pengguna | ✓ | — | — |
| Ganti kata sandi sendiri (`/pengaturan?tab=akun`) | ✓ | ✓ | ✓ |

Pemilik mengelola pengguna di `/pengaturan?tab=pengguna`: tambah, ubah nama/email/peran,
reset kata sandi, arsipkan. Minimal satu pemilik aktif harus ada, dan pemilik tidak bisa
mengarsipkan akunnya sendiri. Instalasi 0.1.0/0.2.0 yang dimigrasi lewat `npm run db:setup`
mendapat email sementara `<nama>@toko.local` (pemilik lama: `pemilik@toko.local`) dengan
kata sandi = PIN lamanya; ubah di Pengaturan → Akun.

### Environment

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | ya | Connection string Neon (pooled). |
| `AUTH_SECRET` | ya | Kunci HMAC cookie sesi. `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` |

### Skrip

| Skrip | Fungsi |
| --- | --- |
| `npm run dev` | Server pengembangan. |
| `npm run build` / `npm start` | Build dan jalankan produksi. |
| `npm run lint` | ESLint. |
| `npm test` | Unit test (`node --test`). |
| `npm run db:setup` | Terapkan `db/schema.sql` (idempoten). |
| `npm run db:seed` | Isi ulang data contoh (tidak menyentuh baris `app_settings`). |
| `npm run db:verify` | Cek rekonsiliasi stok, kas, dan penomoran struk. |
| `npm run db:reset` | Kosongkan data contoh; `app_settings` dan `users` (toko + pengguna) tetap. Pakai sebelum toko dipakai sungguhan. |
| `node tests/ui/login-check.mjs` | Cek UI `/masuk` di 1440/1024/390/320 + toggle sandi + validasi (butuh `npm run dev` dan Chrome). |
| `node tests/ui/marketing-shots.mjs` | Ambil ulang screenshot aplikasi dan render `marketing/flyer-toko-pintar.png` (butuh `npm run dev` + user demo flyer). |
| `node tests/ui/e2e-demo.mjs` | Rekam demo E2E (login → dashboard → kasir → pembayaran → laporan) jadi `marketing/e2e-demo.mp4` + `.gif` (butuh `npm run dev`, Chrome, ffmpeg). |
| `node tests/ui/create-test-users.mjs` | Buat/segarkan akun uji `pemilik.uji@toko.local`, `admin.uji@toko.local`, `kasir.demo@toko.local` (butuh `--env-file=.env.local`). |
| `node tests/ui/render-manual.mjs` | Render `docs/manual/toko-pintar-manual.html` → `docs/manual/toko-pintar-manual.pdf` (13 halaman A4). |

## Struktur

```
db/                 schema.sql, seed.sql, setup.mjs
src/app/(app)/      dashboard, produk, stok, kas, kasbon, member, promo, laporan, pengaturan
src/app/(kasir)/    layar kasir layar penuh
src/app/(print)/    struk 58/80mm
src/app/(auth)/     masuk · src/app/setup/ inisialisasi toko
src/app/actions/    server action (satu-satunya jalur mutasi)
src/lib/            db, auth, uang, tanggal, produk, stok, promo, kas, kasbon, pelanggan, struk, laporan
src/components/ui/  kit UI buatan sendiri (tanpa dependency)
```

## Deploy

Proyek Vercel terhubung ke repo ini; `DATABASE_URL` dan `AUTH_SECRET` diset untuk production, preview, dan development. Setelah clone baru:

```bash
vercel link
vercel env pull .env.local
npm run db:setup
vercel --prod
```

## Catatan desain

- Uang selalu integer rupiah, waktu mengikuti hari bisnis `Asia/Jakarta`.
- Stok bukan angka bebas: `stock_movements` adalah sumber kebenaran, `products.stok` hanya cache yang dijaga constraint.
- `kas_entries` mencatat uang fisik di laci. Penjualan QRIS/transfer/debit tidak menambah saldo laci; omzet per metode dibaca dari `sales`.
- Void membalik stok dan kas pada tanggal bisnis hari ini, bukan tanggal transaksi asal.
