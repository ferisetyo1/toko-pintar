# Discovery — bundel, promo, barcode, laci kas, riwayat member

Tanggal: 2026-12-15 · Status: brainstormed · Masukan penguji 0.4.0

## Masalah

Penguji produk meminta lima kemampuan yang dianggap standar warung modern
(referensi Buku Warung):

1. **Bundling produk.** Warung menjual paket (mis. kopi + gula, paket sembako)
   dengan satu harga. Hari ini setiap komponen harus dimasukkan ke keranjang
   satu per satu, dan stok komponen tidak berkurang otomatis saat paket terjual.
2. **Promo.** Pemilik membuat promo member atau promo event dengan masa berlaku.
   Hari ini hanya ada diskon manual per transaksi; tidak ada promo bernama yang
   bisa diaktifkan kasir dan tidak ada riwayat promo di struk.
3. **Scan barcode.** Produk tidak punya kolom barcode. Kasir, petugas opname,
   dan penerimaan barang (kulakan) hanya bisa mencari nama/SKU dengan ketikan.
   Scanner barcode USB/Bluetooth bekerja sebagai keyboard (keyboard wedge),
   mengirim kode lalu Enter.
4. **Laci kas otomatis.** Laci kas yang tersambung ke printer thermal (RJ11)
   bisa dibuka dengan perintah ESC/POS. Kasir ingin laci terbuka saat transaksi
   tunai tanpa menekan tombol terpisah. Ini bergantung pada printer yang sudah
   dipakai lewat Web Bluetooth.
5. **Riwayat transaksi member.** Member (`pelanggan`) hanya menampilkan total
   belanja dan kunjungan; klik baris membuka daftar transaksi umum dengan filter
   member. Pemilik/kasir ingin satu halaman detail member berisi profil dan
   riwayat transaksi member tersebut.

## Pengguna

- **Kasir** — scan barcode di layar kasir, memilih promo, melihat harga paket,
  mencetak struk (dan laci terbuka untuk tunai).
- **Pemilik / admin** — membuat produk bundel + komponen, mengisi barcode,
  membuat promo, scan barcode saat opname/kulakan, melihat riwayat member.
- **Petugas opname/kulakan** — scan barcode untuk memilih produk dengan cepat.
- **Member** — bukan pengguna login terpisah; riwayat dilihat oleh staf dari
  halaman member. Tidak ada portal/login member di rilis ini.

## Arah solusi

Satu rilis 0.5.0 yang menambahkan:

- kolom `barcode` unik pada produk aktif, dicari di kasir/produk/opname/kulakan;
- produk `is_bundle` dengan tabel komponen `bundle_items`; penjualan bundel
  memecah kebutuhan stok ke komponen di transaksi SQL yang sama, void
  memulihkan komponen dari pergerakan stok asli;
- tabel `promos` (persen/nominal, minimal belanja, khusus member, rentang
  tanggal, aktif) dengan snapshot promo di `sales` sehingga struk lama tidak
  berubah saat promo diedit/dihapus;
- perintah ESC/POS drawer kick (`ESC p`) ditambahkan ke cetak Bluetooth untuk
  transaksi tunai;
- halaman `/member/[id]` berisi profil, ringkasan, dan riwayat transaksi;
- tetap tanpa dependensi baru, tanpa kamera barcode, tanpa driver laci di luar
  printer ESC/POS.

## Opsi yang dipertimbangkan

| Keputusan | Opsi | Alasan |
| --- | --- | --- |
| Stok bundel | (a) stok tersendiri untuk produk bundel, (b) turunan dari stok komponen | (b). ADR 0003: ledger stok kanonik; stok bundel = `min(floor(stok komponen / qty))`, penjualan mengurangi komponen. Tidak ada ledger ganda yang bisa menyimpang. |
| Barcode | (a) kamera browser + pustaka decoder, (b) input keyboard wedge | (b). Scanner USB/Bluetooth sudah mengirim teks + Enter; tanpa dependensi baru. Kamera bisa ditambah nanti tanpa mengubah skema. |
| Promo | (a) kode kupon yang diketik, (b) pilih dari daftar promo aktif | (b). Warung kecil tidak butuh manajemen kupon; kasir memilih promo yang berlaku. Satu promo per transaksi. |
| Diskon + promo | (a) promo menggantikan diskon manual, (b) promo dihitung setelah diskon manual | (b). Kasir tetap bisa memberi diskon manual (F4) lalu promo; PPN dihitung dari dasar setelah keduanya. |
| Laci kas | (a) WebUSB/driver khusus, (b) perintah ESC/POS lewat printer Bluetooth yang ada | (b). Printer thermal 58/80mm umumnya punya port RJ11 laci; tidak ada dependensi baru. Browser print biasa tidak bisa memicu laci — dicatat sebagai batasan. |
| Riwayat member | (a) login/portal member terpisah, (b) halaman detail member untuk staf | (b). Belum ada identitas/login member; permintaan berasal dari penguji staf yang ingin melihat riwayat per member. |

## Ukuran keberhasilan

- Menjual satu produk bundel mengurangi stok komponen sesuai qty komponen dan
  void mengembalikannya; stok negatif tetap ditolak kecuali pengaturan toko.
- Scan barcode di kasir langsung menambah produk yang cocok dalam satu Enter;
  scan di opname memilih baris produk; scan di kulakan menambah baris.
- Promo member menolak transaksi tanpa member; promo kedaluwarsa ditolak;
  total di struk, detail transaksi, dan layar kasir sama.
- Cetak Bluetooth transaksi tunai mengirim urutan drawer kick setelah potong
  kertas; cetak non-tunai tidak.
- Halaman `/member/[id]` menampilkan riwayat transaksi selesai/void dengan
  tautan ke detail transaksi.

## Pertanyaan terbuka

- Verifikasi fisik printer/laci dan scanner tidak tersedia di lingkungan
  pengembangan; verifikasi dilakukan lewat byte ESC/POS unit test dan alur
  keyboard wedge di browser. Pemilik perlu menguji perangkat nyata.
- Apakah promo boleh digabung dengan diskon manual? Diputuskan ya (promo
  dihitung setelah diskon manual) dan dicatat di spec/ADR.

## Catatan domain

- **Bundel** — produk yang dijual sebagai paket dan mengurangi stok komponen.
- **Komponen bundel** — produk non-bundel + qty per satu bundel.
- **Promo** — potongan bernama dengan tipe, minimum belanja, flag member, dan
  rentang tanggal.
- **Barcode** — kode optik produk yang diketik scanner sebagai keyboard.
- **Drawer kick** — perintah ESC/POS untuk membuka laci kas lewat printer.
