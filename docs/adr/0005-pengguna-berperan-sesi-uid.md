# ADR 0005 — Pengguna berperan, sesi berbasis `uid`

- Status: sebagian digantikan ADR 0006 (login email + kata sandi)
- Tanggal: 2026-12-15
- Menggantikan: ADR 0002 (PIN sesi, satu operator)

## Konteks

ADR 0002 memberi satu PIN per instalasi (`app_settings.pin_hash`) dan satu
identitas `actor = 'pemilik'` di sesi. Warung yang punya lebih dari satu orang
tidak bisa membedakan kasir dari pemilik, dan PIN pemilik harus dibagikan agar
orang lain bisa menjual. Setiap penulisan sudah menyimpan nama kasir, tetapi
namanya selalu `pemilik`.

## Keputusan

1. Identitas pindah ke tabel `users` (`nama`, `role`, `pin_hash`, `pin_index`,
   `arsip`). Tiga peran tetap: `pemilik`, `admin`, `kasir`; tidak ada peran
   kustom.
2. Login tetap **PIN saja**. `pin_index = HMAC(AUTH_SECRET, 'pin:'||pin)`
   memberi lookup O(1) dan indeks unik mencegah dua pengguna aktif berbagi PIN.
   Pengguna hasil migrasi menyimpan `pin_index` null dan mengisinya saat login
   pertama berhasil (PIN asli tidak bisa diturunkan dari hash scrypt).
3. Cookie sesi hanya membawa `{ v: 2, uid, iat, exp }`. Peran **tidak** disimpan
   di cookie; `requireSession()` membaca baris pengguna setiap request sehingga
   perubahan peran atau pengarsipan berlaku seketika.
4. Izin adalah fungsi murni `can(role, area)` di `src/lib/roles.ts`, dipakai oleh
   nav (filter) dan server (guard). Action memakai `requireRole(...)`, halaman
   memakai `requireAccess(area)`.
5. Atribusi historis tidak berubah: `sales.kasir` tetap teks nama, tanpa FK,
   supaya mengganti nama atau mengarsipkan pengguna tidak menulis ulang riwayat.

## Konsekuensi

- Positif: satu PIN per orang, jejak "siapa memvoid" jadi nyata, kasir tidak
  bisa membuka laporan atau mengubah harga; tidak ada dependensi baru.
- Negatif: setiap request menambah satu query baca pengguna (di-cache per
  request lewat `cache()`); PIN tetap kredensial lemah, jadi throttle per IP
  dipertahankan.
- Netral: `app_settings.pin_hash` tetap ada sebagai sumber migrasi dan ditulis
  oleh `/setup`, tetapi tidak pernah dibaca untuk login setelah `users` terisi.

## Alternatif yang ditolak

- **Username + PIN.** Aman terhadap tabrakan PIN, tetapi memperlambat antrean di
  meja kasir dan menambah satu kolom isian yang harus dihafal staf.
- **Pilih nama lalu PIN.** Membocorkan daftar karyawan ke layar depan toko.
- **Peran di cookie.** Sesi 12 jam berarti peran yang dicabut masih berlaku
  sampai cookie kedaluwarsa; membaca baris lebih murah daripada risiko itu.
- **Tabel audit terpisah.** Menambah volume tulis tanpa menjawab pertanyaan
  pemilik ("siapa yang memvoid?") yang sudah terjawab oleh kolom yang ada.
