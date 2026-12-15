# Spec — bundel, promo, barcode, laci kas, riwayat member

Tanggal: 2026-12-15 · Masukan: `discovery.md` · Status: ready-for-agent

Kosa kata mengikuti `GLOSSARY.md` dan catatan domain di discovery. Istilah baru:
**bundel**, **komponen bundel**, **promo**, **barcode**, **drawer kick**.

## 1. Cerita pengguna

**B1 — Produk punya barcode.** Sebagai pemilik/admin, saya bisa mengisi barcode
pada produk (saat tambah atau ubah) dan barcode unik di antara produk aktif.
- Barcode opsional, maksimal 40 karakter, di-trim; produk aktif dengan barcode
  sama ditolak `BARCODE_DIPAKAI`.
- Pencarian produk (daftar produk dan kasir) mencocokkan nama, SKU, atau
  barcode.

**B2 — Scan barcode di kasir.** Sebagai kasir, saya memindai barcode ke kolom
cari/scan di `/kasir` lalu menekan Enter; produk yang cocok langsung masuk
keranjang (atau qty bertambah).
- Kecocokan persis barcode didahulukan daripada SKU/nama; jika tidak ada
  kecocokan persis, perilaku Enter yang lama (SKU persis atau hasil pertama)
  tetap.
- Produk bundel bisa dipindai seperti produk biasa.

**B3 — Scan barcode di opname dan kulakan.** Sebagai pemilik/admin, saya bisa
memindai barcode di `/stok/opname` untuk memilih baris produk yang akan
dihitung, dan di `/stok/kulakan` untuk menambahkan produk ke baris kulakan.
- Ketikan nama/SKU tetap bekerja seperti sebelumnya.

**U1 — Produk bundel.** Sebagai pemilik/admin, saya bisa menandai produk
sebagai bundel dan memilih komponen (produk non-bundel + qty minimal 1).
- Bundel minimal punya satu komponen; komponen tidak boleh dirinya sendiri,
  produk bundel lain, produk arsip, atau duplikat.
- Stok bundel yang ditampilkan adalah turunan: `min(floor(stok komponen / qty
  komponen))`; produk bundel tidak punya pergerakan stok sendiri.
- Harga jual dan harga modal bundel diisi manual oleh pemilik/admin.
- Form tambah/ubah produk menampilkan field barcode, centang bundel, dan editor
  komponen saat bundel aktif.

**U2 — Menjual bundel.** Sebagai kasir, saya menjual bundel seperti produk
biasa. Saat checkout, stok setiap komponen berkurang sebesar `qty bundel × qty
komponen`.
- Jika stok komponen tidak cukup (dan stok minus tidak diizinkan), transaksi
  ditolak `STOK_KURANG` dan tidak ada perubahan tersimpan.
- Baris `sale_lines` mencatat produk bundel dengan harga dan HPP beku seperti
  produk biasa; HPP bundel memakai `harga_modal` bundel.
- Void transaksi menjual bundel mengembalikan stok komponen sesuai pergerakan
  stok penjualan asli.

**P1 — Pemilik/admin mengelola promo.** Sebagai pemilik/admin, saya membuka
`/promo` (area baru `promo`, hanya pemilik/admin) untuk membuat, mengubah, dan
menonaktifkan promo.
- Field: nama (1–60), tipe `persen` (1–100) atau `nominal` (>0), minimal
  belanja (≥0), khusus member (ya/tidak), tanggal mulai, tanggal selesai
  (`selesai ≥ mulai`), aktif (ya/tidak).
- Daftar promo menampilkan status aktif/nonaktif dan periode.

**P2 — Menerapkan promo di kasir.** Sebagai kasir, saya memilih satu promo
aktif yang berlaku hari ini dari keranjang (atau tanpa promo).
- Promo yang berlaku hari ini dikirim server ke layar kasir; promo khusus
  member tidak bisa dipilih tanpa member.
- Diskon manual (F4) dihitung lebih dulu; promo dihitung dari `subtotal −
  diskon manual`. Promo persen dibulatkan ke rupiah terdekat; nominal dibatasi
  maksimal sisa dasar. Minimal belanja dicek terhadap `subtotal − diskon
  manual`.
- Server memvalidasi promo di transaksi SQL: promo harus ada, aktif, tanggal
  toko dalam rentang, member ada jika khusus member, dan minimal belanja
  terpenuhi; jika tidak, transaksi ditolak `PROMO_TIDAK_BERLAKU`.
- `sales` menyimpan `promo_id`, snapshot `promo_nama`, dan `promo_diskon`;
  total = `subtotal − diskon − promo_diskon + ppn`. PPN dihitung dari dasar
  setelah kedua potongan.
- Struk (layar, cetak, WA, ESC/POS) dan detail transaksi menampilkan potongan
  promo bila > 0.

**L1 — Laci kas terbuka saat cetak tunai.** Sebagai kasir, saat mencetak struk
transaksi `tunai` lewat printer thermal Bluetooth, perangkat menerima perintah
drawer kick ESC/POS (`ESC p 0 0x19 0xFA`) setelah potong kertas.
- Transaksi non-tunai tidak mengirim drawer kick.
- Tidak ada dependensi atau driver baru; browser print biasa tidak memicu laci.
  Printer/laci nyata harus diuji pemilik.

**M1 — Riwayat transaksi per member.** Sebagai pengguna yang boleh membuka
area member (semua peran), saya membuka `/member/[id]` untuk melihat profil
member, ringkasan kunjungan/total belanja, dan daftar transaksi member (terbaru
dulu, termasuk status void) dengan tautan ke detail transaksi.
- Klik baris di tabel member menuju `/member/[id]` (bukan daftar transaksi
  umum).
- Member tidak ditemukan → halaman 404.

## 2. Keputusan implementasi

- **Skema idempoten** di `db/schema.sql`: kolom `products.barcode` (default
  `''`), `products.is_bundle` (default false), indeks unik parsial barcode
  aktif; tabel `bundle_items`; tabel `promos`; kolom `sales.promo_id`,
  `promo_nama`, `promo_diskon`; constraint total diperbarui untuk mengurangi
  `promo_diskon` dan constraint `diskon + promo_diskon <= subtotal`.
- **Modul**: `lib/products` menangani barcode/bundel dan stok turunan;
  `lib/promo.ts` pure (tipe + hitung diskon promo, client-safe);
  `lib/promos.ts` DB CRUD promo; `lib/sales-checkout` memecah komponen bundel
  dan menghitung promo di SQL; `lib/sales-void` memulihkan dari pergerakan
  penjualan; `lib/receipt` menambah baris promo dan drawer kick;
  `lib/sales-read` membaca snapshot promo dan riwayat member.
- **Stok turunan** dihitung di query produk/kasir (`min(floor(stok/qty))`);
  `products.stok` bundel tetap 0 dan tanpa ledger.
- **Pemetaan error baru** di `lib/db`: `BARCODE_DIPAKAI`,
  `BUNDEL_TIDAK_VALID`, `PROMO_TIDAK_VALID`, `PROMO_TIDAK_BERLAKU`.
- **Peran**: area `promo` untuk `pemilik`/`admin`; halaman dan action promo
  memakai guard server yang sama dengan produk.
- **Tanpa dependensi baru**.

## 3. Keputusan pengujian

- **Unit (`tests/calc.test.ts`)**: `hitungPromo` (persen, nominal, minimal
  belanja, batas maksimal, khusus member), `computeSaleTotals` dengan
  `promoDiskon`, `buildEscPos` menyertakan drawer kick untuk tunai dan tidak
  untuk qris (cek byte akhir), `receiptLines` menampilkan baris promo.
- **DB (`tests/db/catalog.test.ts`, `tests/db/promos.test.ts`)**: barcode unik
  dan pencarian; simpan bundel + komponen; jual bundel mengurangi komponen;
  stok kurang ditolak; void memulihkan komponen; promo persen/nominal dihitung
  server; promo member tanpa member ditolak; promo kedaluwarsa/minimum tidak
  terpenuhi ditolak; total dengan diskon manual + promo cocok dengan
  `computeSaleTotals`.
- **HTTP/visual**: alur penjualan lama tetap lulus; verifikasi browser untuk
  scan barcode, form bundel, halaman promo, riwayat member, dan mobile 390px.

## 4. Di luar lingkup

- Kamera barcode / decoder gambar.
- Portal atau login member terpisah.
- Kupon dengan kode unik, promo bertumpuk, atau promo per produk/kategori.
- Integrasi driver laci kas di luar perintah ESC/POS printer Bluetooth.
- Perubahan alur cetak browser, WhatsApp, atau Bluetooth selain tambahan
  drawer kick.

## 5. Acceptance rilis

1. `npx tsc --noEmit`, `npm run lint`, `npm run build`, test unit/DB/HTTP lulus;
   `npm run db:setup` idempoten dan `npm run db:verify` OK.
2. Kelima kemampuan dapat didemokan di browser desktop dan 390×844 tanpa
   regresi kasir dua kolom, struk, peran, dan login.
