# ADR 0007 — Bundel stok turunan, promo server-authoritative, barcode teks, drawer kick ESC/POS

- Status: diterima
- Tanggal: 2026-12-15

## Konteks

Tester meminta lima kemampuan untuk 0.5.0: bundel produk, promo, scan barcode
produk/opname/transaksi, laci kas terbuka saat transaksi tunai, dan riwayat
transaksi member. Sistem berjalan di Neon HTTP batch non-interaktif (ADR 0001)
dan ledger stok kanonik (ADR 0003).

## Keputusan

1. **Bundel tanpa ledger sendiri.** `products.is_bundle` + `bundle_items`
   (komponen, qty). Stok bundel adalah turunan `min(floor(stok komponen / qty
   komponen))` di query baca. Penjualan bundel memecah komponen di SQL
   (S3/S4 `createSale`) dan menulis movement `penjualan` per komponen; void
   memulihkan dari movement `penjualan` asli (`sales-void.ts`). Produk bundel
   tidak bisa opname/kulakan langsung.
2. **Promo dihitung dan divalidasi di SQL.** Satu promo per transaksi, aktif
   dan berlaku pada tanggal toko, opsional khusus member, minimal belanja
   dicek terhadap `subtotal − diskon manual`. Diskon manual dulu, promo dari
   sisanya, PPN setelah keduanya. `sales` menyimpan `promo_id` + snapshot
   `promo_nama`/`promo_diskon`; struk dan detail membaca snapshot, bukan promo
   hidup. `lib/promo.ts` pure dipakai preview client dan diuji terhadap SQL.
3. **Barcode keyboard-wedge.** Kolom `products.barcode` (maks 40, trim), unik
   parsial di antara produk aktif. Scanner USB/Bluetooth dianggap keyboard
   yang mengirim teks + Enter; tidak ada decoder kamera maupun dependensi baru.
4. **Drawer kick ESC/POS.** Setelah perintah potong, `buildEscPos` menambahkan
   `ESC p 0 0x19 0xFA` hanya untuk metode `tunai`. Browser print biasa tidak
   memicu laci. Verifikasi hardware menjadi tanggung jawab pemilik.
5. **Riwayat member adalah halaman staf.** `/member/[id]` menampilkan profil,
   ringkasan, dan transaksi (termasuk void); semua peran dengan area `member`
   boleh membuka. Tidak ada portal login member.

## Konsekuensi

- Positif: tidak ada stok ganda untuk bundel; pemulihan void otomatis benar;
  struk historis tidak berubah saat promo diedit; nol dependensi baru.
- Negatif: drawer kick hanya bekerja lewat Web Bluetooth ESC/POS, bukan cetak
  browser; barcode butuh scanner keyboard-wedge atau ketik manual.
- Netral: area izin baru `promo` untuk pemilik/admin.
