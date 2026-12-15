# Toko Pintar

POS + pembukuan untuk warung: kasir cepat, stok yang bisa diaudit, kas laci yang selalu cocok, kasbon pelanggan, dan laporan harian. Satu toko, beberapa pengguna berperan (pemilik, admin, kasir), dipakai dari browser HP atau laptop.

## Fitur

- **Kasir** — grid produk, keranjang, diskon, PPN opsional, tunai/QRIS/transfer/debit/kasbon, kembalian otomatis, member opsional.
- **Struk** — cetak browser 58/80mm, printer thermal Bluetooth (ESC/POS via Web Bluetooth), atau kirim teks struk ke WhatsApp lewat `wa.me`.
- **Stok** — ledger pergerakan append-only, stok opname, kulakan, peringatan stok minimum, nilai stok (modal & jual).
- **Transaksi** — cari/filter, detail dengan HPP beku saat transaksi, void yang mengembalikan stok dan kas.
- **Kas** — buku kas = isi laci (bukan omzet). Catat masuk/keluar, tutup buku harian dengan selisih.
- **Kasbon** — piutang pelanggan, cicilan, jatuh tempo, hapus tagih.
- **Member** — direktori pelanggan dengan kunjungan, total belanja, dan transaksi terakhir.
- **Laporan** — omzet, HPP, laba, top produk, split metode bayar, piutang dihapuskan, saldo kas.
- **Pengaturan** — identitas toko, PIN, lebar struk, footer struk, PPN, izin stok minus.

## Stack

Next.js 16.5 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Neon Postgres lewat `@neondatabase/serverless` (SQL langsung, tanpa ORM) · auth PIN + cookie HMAC.

## Menjalankan lokal

```bash
npm install
cp .env.example .env.local        # isi DATABASE_URL + AUTH_SECRET
npm run db:setup -- --seed        # skema + data contoh 30 hari
npm run dev
```

Buka `http://localhost:3000` → `/setup` untuk membuat toko dan PIN pertama.

### Peran

Login tetap **PIN saja**: sistem mencari pengguna aktif yang PIN-nya cocok, jadi
tidak ada username yang harus dihafal di meja kasir. Satu PIN hanya boleh dipakai
satu pengguna aktif.

| Area | pemilik | admin | kasir |
| --- | :---: | :---: | :---: |
| Kasir, transaksi (lihat), produk (lihat), stok (lihat) | ✓ | ✓ | ✓ |
| Kasbon, member | ✓ | ✓ | ✓ |
| Dashboard, void, tulis produk, kulakan/opname, kas, laporan | ✓ | ✓ | — |
| Pengaturan toko/struk, kelola pengguna | ✓ | — | — |
| Ganti PIN sendiri (`/pengaturan?tab=akun`) | ✓ | ✓ | ✓ |

Pemilik mengelola pengguna di `/pengaturan?tab=pengguna`: tambah, ubah nama/peran,
reset PIN, arsipkan. Minimal satu pemilik aktif harus ada, dan pemilik tidak bisa
mengarsipkan akunnya sendiri. Instalasi 0.1.0 otomatis mendapat satu pengguna
`pemilik` dengan PIN lamanya saat `npm run db:setup` dijalankan.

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

## Struktur

```
db/                 schema.sql, seed.sql, setup.mjs
src/app/(app)/      dashboard, produk, stok, kas, kasbon, member, laporan, pengaturan
src/app/(kasir)/    layar kasir layar penuh
src/app/(print)/    struk 58/80mm
src/app/(auth)/     masuk · src/app/setup/ inisialisasi toko
src/app/actions/    server action (satu-satunya jalur mutasi)
src/lib/            db, auth, uang, tanggal, produk, stok, kas, kasbon, pelanggan, struk, laporan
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
