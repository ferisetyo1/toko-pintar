# Discovery — login dua panel + flyer

Tanggal: 2026-12-15 · Status: selesai · Masukan: permintaan pemilik, referensi flyer `Absensi HR`

## Masalah

1. **Halaman masuk terasa seperti kartu sementara.** `(auth)/layout.tsx` hanya
   menaruh satu kartu `max-w-[360px]` di tengah layar lebar. Tidak ada identitas
   toko, nilai produk, atau konteks peran; pemilik yang membuka aplikasi di
   desktop melihat ruang kosong, bukan aplikasi toko yang meyakinkan.
2. **Kata sandi tidak bisa diperiksa.** Salah ketik tidak terlihat sampai login
   gagal dan seluruh field dikosongkan. Kasir di HP harus mengetik ulang.
3. **Materi promosi belum ada.** Screenshot aplikasi sudah ada di
   `marketing/shots/`, tetapi belum ada flyer yang menjelaskan Toko Pintar dalam
   satu gambar seperti flyer referensi `Absensi HR`.

## Kebutuhan nyata

- Login tetap **satu pintu** (`/masuk`, email + kata sandi, ADR 0006). Tidak ada
  perubahan skema, action, atau aturan throttle.
- Desktop: panel merek dan panel formulir berdampingan; terasa seperti produk,
  bukan halaman admin.
- Mobile (<1024px): panel merek dipadatkan menjadi header indigo, formulir tetap
  di atas lipatan, target sentuh 44px.
- Semua state lama (validasi, throttle 5 menit, error, loading) dipertahankan.
- Flyer gaya referensi (2:3, headline besar, mockup perangkat, kartu fitur, CTA)
  memakai screenshot asli Toko Pintar dan palet indigo aplikasi.

## Opsi yang dipertimbangkan

| Keputusan | Opsi | Alasan |
| --- | --- | --- |
| Panel kiri | (a) ilustrasi stok · (b) panel indigo dengan brand, headline, tiga fitur | (b) tanpa aset baru, konsisten dengan token, cepat dirender |
| Mobile | (a) panel kiri ditumpuk · (b) header ringkas + kartu formulir | (b) formulir tetap terlihat tanpa scroll berlebihan |
| Toggle sandi | (a) ikon mata · (b) tombol teks "Tampilkan"/"Sembunyikan" | (b) jelas untuk pembaca layar, tanpa menambah ikon |
| Flyer | (a) gambar hasil AI · (b) HTML 640×960 dirender Puppeteer | (b) teks tajam, screenshot aplikasi asli, bisa diregenerasi |

## Di luar lingkup

- "Lupa kata sandi" mandiri, 2FA, login Google, sesi "ingat saya".
- Perubahan halaman `/setup` atau halaman aplikasi lain.
- Multi-bahasa.

## Risiko yang diterima

- Panel kiri memakai teks statis yang menyebut fitur inti; perubahan nama fitur
  harus ikut memperbarui halaman.
- Tombol toggle menambah satu tab stop antara kata sandi dan tombol Masuk.
