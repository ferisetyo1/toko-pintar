# Spec — peran pengguna + penyegaran tampilan

Tanggal: 2026-12-15 · Masukan: `discovery.md` · Status: siap ditiketkan

Kosa kata: **pengguna** (baris `users`), **peran** (`pemilik` | `admin` |
`kasir`), **izin** (peta peran → area). Istilah POS lain mengikuti `GLOSSARY.md`.

## 1. Cerita pengguna — peran

**R1 · Masuk dengan PIN dikenali.** Sebagai pengguna, saya mengetik PIN 4–6 angka
di `/masuk` dan masuk sebagai diri saya; nama dan peran saya tampil di shell.
- PIN hanya dicocokkan ke pengguna aktif (`arsip = false`).
- PIN yang sama tidak boleh dimiliki dua pengguna aktif: menyimpan pengguna
  dengan PIN yang sudah dipakai ditolak `PIN_DIPAKAI`.
- PIN salah 5× dalam 5 menit mengunci percobaan dari IP itu (`PIN_THROTTLED`),
  sama seperti 0.1.0.
- Sesi menyimpan `uid`, `nama`, `role`; umur 12 jam; cookie `tp_session` tetap
  `httpOnly`, `sameSite=lax`, `secure` di produksi.

**R2 · Peran membatasi navigasi.** Sidebar hanya menampilkan area yang boleh
dibuka peran saya; area terlarang tidak dirender (bukan sekadar disabled).
- `kasir`: Kasir, Transaksi, Produk (baca), Stok (baca), Kasbon, Member.
- `admin`: semua kecuali Pengaturan.
- `pemilik`: semua.

**R3 · Peran ditegakkan di server.** Membuka URL area terlarang dengan sesi
`kasir` mengalihkan ke `/kasir` dengan pesan "Peran Anda tidak membuka halaman
ini."; memanggil server action terlarang mengembalikan
`{ ok: false, code: 'TIDAK_BERHAK' }` tanpa menulis apa pun.
- Guard halaman: `requireAccess(area)`; guard action: `requireRole(...peran)`.
- Void transaksi: `pemilik`, `admin`. Tulis produk/stok/kas: `pemilik`, `admin`.
  Laporan: `pemilik`, `admin`. Pengaturan + pengguna: `pemilik`.
  Kasir, kasbon (buat/bayar), member (buat/ubah): semua peran.

**R4 · Kasir tidak mendarat di dashboard.** `kasir` yang membuka `/` dialihkan
ke `/kasir`; dashboard tetap untuk `pemilik`/`admin`.

**R5 · Pemilik mengelola pengguna.** Di `/pengaturan?tab=pengguna` (hanya
`pemilik`) saya bisa menambah pengguna (nama, peran, PIN), mengganti nama/peran,
mereset PIN, dan mengarsipkan pengguna.
- Minimal satu pengguna aktif berperan `pemilik` harus selalu ada: mengarsipkan
  atau menurunkan peran pemilik terakhir ditolak `PEMILIK_TERAKHIR`.
- Pemilik tidak bisa mengarsipkan dirinya sendiri (`TIDAK_BISA_ARSIP_SENDIRI`).
- Nama unik antar pengguna aktif (`NAMA_DIPAKAI`), 1–40 karakter.
- Pengguna yang diarsipkan hilang dari pilihan login tetapi namanya tetap di
  transaksi lama.

**R6 · Atribusi tetap terbaca.** `sales.kasir` menyimpan nama pengguna saat
transaksi; mengubah nama pengguna tidak mengubah transaksi lama.

**R7 · Migrasi tanpa kehilangan akses.** Instalasi 0.1.0 yang sudah punya
`app_settings.pin_hash` otomatis mendapat satu pengguna `pemilik` bernama
`app_settings.kasir_nama` dengan PIN yang sama. `/setup` membuat pengguna
`pemilik` baru sekaligus.

## 2. Cerita pengguna — tampilan (vibe referensi 2026-12-15)

**V1 · Shell putih dengan kolom tengah.** Sidebar putih 264px tanpa ikon, kartu
logo indigo + nama toko + label peran; konten di kolom `max-width: 1040px` yang
di tengah dengan latar `#f9fafb`.
- Nav item 40px, radius 10px; aktif `#eef2ff` + teks `#4338ca`, non-aktif
  `#374151`; badge angka tetap muncul sebagai pil kecil.
- Tombol lipat sidebar (1024–1279px) tetap ada, hanya berubah gaya.

**V2 · Baris pengguna di atas.** Avatar inisial 32px (latar `#eef2ff`, teks
indigo), nama 14px semibold, peran 12px muted, dan tombol `Keluar` bergaya
sekunder di kanan. Tanggal bisnis dan saldo kas tetap tampil sebagai teks muted,
bukan chip abu-abu.

**V3 · Judul halaman besar.** `h1` 26px semibold, subtitle 14px muted, aksi
halaman di kanan sebagai tombol sekunder 36px.

**V4 · Kartu angka.** Empat kartu statistik: putih, border `#e5e7eb`, radius 12,
padding 20px; label 13px muted, angka 30px semibold, keterangan 12px berwarna
semantik (`sukses` hijau, `peringatan` oranye, `bahaya` merah).

**V5 · Chip pil.** Filter memakai pil radius penuh: aktif indigo penuh teks
putih, non-aktif putih + border; tetap satu tab stop per grup (roving) dan tetap
`aria-current` untuk chip yang mengubah URL.

**V6 · Tabel kartu.** Tabel dibungkus kartu radius 12; header 11px uppercase
letter-spacing 0.04em muted; baris 56–64px dengan avatar/inisial bila ada nama
orang; badge status berbentuk pil.

**V7 · Primitif konsisten.** `Card` radius 12, `Button` radius 10 (lg 36px, md
32px, sm 28px), `Input`/`Select` radius 10 tinggi 36px, fokus ring 2px indigo
offset 2px dari `globals.css` (tidak ada yang menghapus outline).

**V8 · Kasir dan struk tidak mundur.** Grid kasir tetap dua kolom, keranjang
340px, bar bayar tetap, target 44px di `pointer: coarse`, notice <1024px tetap.
`/struk/[id]` tetap hitam-putih ≥7:1, `@page` 58/80mm, tanpa chrome shell.

**V9 · Kontrak aksesibilitas 0.1.0 tetap.** Satu `main`, satu `h1`, `caption` +
`th scope`, dua live region per layar, error `role="alert"`, kontras teks ≥4.5:1
(angka uang hanya `ink`), reduced-motion tetap mematikan transisi.

## 3. Non-tujuan

- Tidak ada perubahan pada matriks posting kas, ledger stok, atau format struk.
- Tidak ada peran kustom, izin per tombol, atau audit terpisah.
- Tidak ada dependensi baru (tanpa pustaka komponen/ikon/state).

## 4. Keputusan pengujian

- **Unit (`tests/calc.test.ts`)**: `can(role, area)` untuk seluruh matriks (3×8),
  `canRole` untuk aksi istimewa, dan normalisasi nama pengguna (trim, unik case-
  insensitive).
- **DB (`tests/db/users.test.ts`)**: buat pengguna + login PIN; PIN ganda ditolak;
  arsip pemilik terakhir ditolak; arsip diri sendiri ditolak; reset PIN membuat
  PIN lama gagal dan baru berhasil; pengguna terarsip tidak bisa login; migrasi
  `app_settings.pin_hash` → pengguna pemilik idempoten.
- **HTTP**: login PIN pemilik → `/pengaturan?tab=pengguna` 200; login PIN kasir →
  `/laporan` 307 ke `/kasir`, `POST` void mengembalikan `TIDAK_BERHAK`.
- **Visual/test manual**: 1024/1280/1440 tanpa scroll horizontal, keyboard-only
  satu penjualan, print preview struk, kontras token baru.

## 5. Acceptance rilis

1. `npm run build`, `npm run lint`, `npm run test` hijau; `npm run db:verify` OK.
2. Tiga peran bisa login dengan PIN masing-masing dan hanya melihat areanya.
3. Void dan tulis master data ditolak untuk `kasir` di server (bukan hanya UI).
4. Tidak mungkin kehilangan pemilik terakhir lewat UI maupun action.
5. Semua halaman memakai token dan shell baru; kasir + struk memenuhi V8.
6. `CHANGELOG.md` mencatat peran dan penyegaran tampilan; ADR 0005 menggantikan
   ADR 0002 sebagai aturan sesi.
