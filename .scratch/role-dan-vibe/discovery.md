# Discovery — peran pengguna + penyegaran tampilan

Tanggal: 2026-12-15 · Status: selesai · Lanjutan dari rilis 0.1.0

## Masalah

1. **Satu PIN untuk semua orang.** `app_settings.pin_hash` adalah satu-satunya
   kredensial (ADR 0002). Warung yang punya 2–3 orang — pemilik, anak yang
   menjaga shift, kasir upahan — tidak bisa membedakan siapa yang menjual, siapa
   yang memvoid, dan siapa yang membuka laporan. PIN pemilik harus dibagikan,
   atau semua orang memakai PIN yang sama dan atribusi di struk (`sales.kasir`)
   jadi tidak berarti.
2. **Tampilan terasa "panel admin padat", bukan "aplikasi warung modern".**
   Sidebar berikon 216px, radius 6–14, palet hangat, tipografi 13px, semua
   permukaan rata. Referensi yang diinginkan pemilik (screenshot 2026-12-15)
   adalah: sidebar putih tanpa ikon, satu kartu logo indigo, konten di kolom
   tengah ~1040px, kartu radius 12 dengan border tipis, angka besar 30px,
   chip pil, badge status pil, dan aksen indigo `#4f46e5`.

## Kebutuhan nyata (bukan solusi)

- Kasir hanya bisa menjual, melihat transaksi, menambah member, menagih kasbon.
- Admin bisa mengelola produk/stok/kas/laporan, tetapi tidak mengatur toko atau
  menambah pengguna.
- Pemilik bisa semuanya, termasuk mengatur pengguna dan PIN orang lain.
- Login tetap **PIN saja** (keypad sudah ada, kasir tidak perlu menghafal
  username); sistem mengenali siapa pemilik PIN itu dan perannya.
- Tampilan baru harus tetap memenuhi kontrak aksesibilitas yang sudah lulus di
  rilis 0.1.0 (kontras, target 44px di kasir, print struk, dua live region).

## Opsi yang dipertimbangkan

| Keputusan | Opsi | Alasan |
| --- | --- | --- |
| Identitas | (a) username + PIN · (b) PIN saja, dicocokkan ke tabel pengguna · (c) pilih nama lalu PIN | (b). Keypad PIN sudah ada; mengetik username di meja kasir memperlambat antrean. (c) membocorkan daftar karyawan ke layar depan. |
| Benturan PIN | (a) tolak saat dibuat · (b) izinkan, ambil yang pertama cocok | (a). Indeks PIN berupa HMAC sehingga lookup O(1) dan tabrakan terdeteksi saat menyimpan. |
| Penegakan peran | (a) hanya di proxy/middleware · (b) guard di halaman + action | (b). Proxy hanya memverifikasi MAC (tanpa DB), jadi tidak tahu peran; guard di server adalah satu-satunya tempat yang bisa dipercaya. |
| Tampilan | (a) tulis ulang dengan pustaka komponen · (b) ubah token + shell + primitif, lalu sapu halaman | (b). Tanpa dependensi baru; 90% efek visual datang dari token, `Sidebar`, `TopBar`, `Card`, `DataTable`, `Button`, `Tabs`. |

## Di luar lingkup

- Multi-toko / multi-tenant.
- Peran kustom atau izin per tombol.
- Tabel audit terpisah per pengguna (atribusi tetap `sales.kasir` + `void_*`).
- Login dengan email/password, 2FA, atau sesi "ingat saya" per perangkat.
- Mengubah alur cetak/Bluetooth/WA yang sudah lulus rilis 0.1.0.

## Risiko yang diterima

- PIN 4–6 digit tetap bisa ditebak; throttle 5 gagal/5 menit per IP dipertahankan
  dan sekarang berlaku per pengguna (bukan per toko).
- Mengarsipkan pengguna tidak menghapus namanya dari transaksi lama (atribusi
  historis harus tetap terbaca).
- Penyegaran visual menyentuh hampir semua halaman; regresi paling mungkin ada
  di kerapatan tabel dan print struk, jadi keduanya masuk acceptance ticket.
