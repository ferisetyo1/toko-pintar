# Design — bundel, promo, barcode, laci kas, riwayat member

Tanggal: 2026-12-15 · Masukan: `spec.md` · Kanonik: `.scratch/bundel-promo-barcode-laci/toko-pintar.fig`

Arah: lanjutkan sistem visual 0.4.0 (putih, satu aksen indigo, radius 12/10/8,
`tabular-nums`). Tidak ada token baru; semua frame memakai token yang sudah ada
di `src/app/globals.css` (`bg`, `surface`, `surface-2`, `border`,
`border-subtle`, `border-strong`, `ink`, `ink-muted`, `ink-subtle`, `primary`,
`primary-soft`, `primary-ink`, semantik `success`/`warning`/`danger`).

## 1. Frame FigCraft (6)

| Frame | Ukuran | Isi |
| --- | --- | --- |
| 01 Kasir — barcode, bundel, promo | 1440×900 | dua kolom lama: kiri search+scan (ikon barcode + tombol Scan), grid produk dengan pil `Bundel` dan badge stok turunan; kanan keranjang dengan baris Promo (pilih promo aktif, badge member-only) dan total Subtotal / Diskon / Promo / PPN / TOTAL |
| 02 Produk — barcode dan editor bundel | 1440×900 | form produk: field Barcode (mono, maks 40), toggle `Produk bundel`, editor komponen (baris produk + qty + hapus, tombol Tambah komponen), kotak stok turunan `min(floor(stok/qty))` |
| 03 Promo — daftar dan status | 1440×900 | `/promo`: PageHeader + tombol `Tambah promo`, tabel Nama / Tipe / Minimal / Khusus member / Periode / Status (badge Aktif/Nonaktif) / aksi |
| 04 Member — profil dan riwayat transaksi | 1440×900 | `/member/[id]`: kartu profil (nama, telepon, catatan), statistik kunjungan/total belanja/terakhir, tabel transaksi (no struk, tanggal, metode, total, status void) dengan tautan detail |
| 05 Opname — scan barcode dan hitung fisik | 1440×900 | `/stok/opname`: kolom scan barcode di atas daftar, baris produk terpilih/fokus, sel hitung fisik + selisih |
| 06 Mobile 390 — kasir scan, promo, bayar | 390×844 | satu kolom: scan barcode, grid produk, keranjang + pemilih promo, tombol Bayar penuh |

Frame 6 memakai pola mobile 0.4.0 (sidebar off-canvas, grid satu kolom,
keranjang `max-h-[45dvh]`).

## 2. Komponen dan perilaku

- **Scan barcode**: input teks biasa (keyboard wedge USB/Bluetooth mengirim
  karakter + Enter). Di `/kasir` Enter mencocokkan barcode persis lebih dulu,
  lalu SKU persis, lalu hasil pertama; di opname Enter memilih/memfokuskan
  baris; di kulakan Enter menambah baris produk. Tidak ada kamera.
- **Bundel**: di grid kasir badge `Bundel` kecil (tone `primary`); stok yang
  ditampilkan adalah stok turunan dari server. Di keranjang tidak perlu
  penanda khusus selain nama; qty dibatasi stok turunan bila stok minus mati.
- **Promo**: baris `Promo` di bawah Member pada panel keranjang membuka
  pemilih (select native / tombol daftar) berisi promo aktif hari ini; promo
  khusus member disabled dengan keterangan `Khusus member` bila belum ada
  member. Promo terpilih tampil sebagai baris `Promo` dengan nominal negatif
  di ringkasan total. Promo direset saat transaksi baru.
- **Form produk**: field Barcode di bawah SKU; toggle bundel (checkbox) dan
  editor komponen (hanya produk aktif non-bundel) muncul saat dicentang; saat
  bundel aktif, field stok awal disembunyikan dan diganti kotak stok turunan.
- **/promo**: tabel padat dengan toolbar cari/status; modal tambah/ubah berisi
  field spec P1; aksi aktif/nonaktif per baris.
- **/member/[id]**: klik baris tabel member menuju halaman ini; tombol kembali
  ke `/member`; tautan detail ke `/transaksi/[id]`.
- **Laci kas**: tidak ada elemen UI baru; perilaku ada di tombol cetak
  Bluetooth yang sudah ada (`Cetak Bluetooth`), hanya untuk metode `tunai`.

## 3. Aksesibilitas

- Semua input scan punya `aria-label` jelas (`Cari produk`, `Scan barcode`);
  hasil scan diumumkan lewat live region yang sudah ada (total keranjang) atau
  toast.
- Pemilih promo adalah kontrol native/berlabel; status disabled promo khusus
  member dijelaskan teks, bukan hanya warna.
- Tabel promo dan riwayat member memakai `<caption class="sr-only">`, header
  `scope="col"`, dan `overflow-x-auto` untuk 390px.
- Kontras mengikuti token 0.4.0; FigCraft `design.audit` dijalankan dan
  `design.fix` memperbaiki 10 temuan kontras; sisa temuan hanya `type.sizes`
  (11 ukuran font 11–26px, wajar untuk skala aplikasi).

## 4. Audit dan ekspor

- `design.audit`: 0 High, 0 Medium selain `type.sizes`, 0 temuan lain.
- Ekspor `.fig` (bukan PNG/SVG/PDF) ke
  `.scratch/bundel-promo-barcode-laci/toko-pintar.fig` (30.121 byte), tanpa
  peringatan. Sesuai keputusan pemilik, Figma tidak dipakai; FigCraft adalah
  kanonik.
- `screenshot` FigCraft hanya mengembalikan gambar untuk verifikasi visual,
  tidak menulis file `shots/`.
