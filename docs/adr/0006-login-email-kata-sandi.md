# ADR 0006 — Login email + kata sandi, pengguna berbasis email

- Status: diterima
- Tanggal: 2026-12-15
- Menggantikan sebagian: ADR 0005 (PIN per pengguna)

## Konteks

ADR 0005 memberi setiap pengguna PIN 4–6 angka yang dicari lewat indeks HMAC.
PIN pendek mudah ditebak, tidak punya identitas yang bisa dikomunikasikan di luar
layar kasir, dan menyulitkan pemilik menambah staf dengan kredensial yang layak.
Pengguna meminta login memakai email + kata sandi.

## Keputusan

1. Tabel `users` menyimpan `email` (unik aktif, case-insensitive) dan
   `password_hash` (scrypt, format `scrypt$N$r$p$salt$hash`). Kolom `pin_hash`
   dan `pin_index` dihapus setelah hash lama disalin ke `password_hash`.
2. Login: validasi email + kata sandi → cari baris aktif lewat `lower(email)` →
   verifikasi scrypt → cookie sesi `{v:2,uid,iat,exp}` tetap sama seperti ADR
   0005 (peran tetap dibaca ulang dari baris pengguna setiap request). Throttle
   per IP 5 percobaan / 5 menit tetap dipertahankan; kegagalan email maupun
   kata sandi menghasilkan pesan generik `Email atau kata sandi salah.`
3. Migrasi 0.2.0 → 0.3.0 idempoten di `db/schema.sql`: hash PIN lama menjadi
   kata sandi (PIN lama = kata sandi lama), email sementara
   `<nama-aman>@toko.local` diisi untuk baris lama; pemilik lama menjadi
   `pemilik@toko.local`. Pemilik dapat mengganti email dan kata sandi di
   Pengaturan.
4. Pengelolaan pengguna (pemilik): tambah/ubah pengguna memuat email;
   `resetUserPassword` menggantikan reset PIN. Semua pengguna dapat mengganti
   kata sandi sendiri di `/pengaturan?tab=akun` dengan verifikasi kata sandi
   lama.
5. `app_settings.pin_hash` tetap ada hanya untuk kompatibilitas skema/setup
   (`/setup` menulis hash yang sama) dan tidak pernah dibaca untuk login.

## Konsekuensi

- Positif: kredensial lebih kuat, identitas pengguna jelas, tidak ada PIN
  bersama; email unik mencegah dua akun aktif tertukar.
- Negatif: login di meja kasir mengetik email lebih lama daripada PIN; throttle
  tetap per instance (in-memory) seperti sebelumnya.
- Netral: pengguna hasil migrasi wajib tahu email sementara dan bahwa PIN
  lamanya sekarang menjadi kata sandi; diumumkan di README dan CHANGELOG.
