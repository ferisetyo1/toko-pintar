# Architecture — pengguna, peran, dan penyegaran tampilan

Tanggal: 2026-12-15 · Masukan: `spec.md`, `design.md` · Menggantikan ADR 0002
dengan ADR 0005.

## 1. Model data

```sql
create table if not exists users (
  id            text primary key,
  nama          text not null check (length(trim(nama)) between 1 and 40),
  role          text not null check (role in ('pemilik', 'admin', 'kasir')),
  pin_hash      text not null,
  -- HMAC(secret, 'pin:'||pin): pencarian O(1) saat login. Null pada pengguna
  -- hasil migrasi 0.1.0, diisi saat login pertama berhasil (lihat §3).
  pin_index     text,
  arsip         boolean not null default false,
  last_login_at timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create unique index if not exists users_nama_aktif_uniq
  on users (lower(nama)) where not arsip;
create unique index if not exists users_pin_index_uniq
  on users (pin_index) where pin_index is not null;
create index if not exists users_role_aktif_idx on users (role) where not arsip;
```

- `app_settings.pin_hash` **tidak dihapus**: ia menjadi sumber migrasi dan tidak
  dibaca setelah `users` terisi. `/setup` tetap menulisnya agar database lama
  bisa di-upgrade, tetapi login tidak pernah membacanya lagi.
- Atribusi transaksi tetap `sales.kasir` (teks nama) + `sales.void_*`; tidak ada
  FK ke `users` supaya riwayat tidak berubah saat pengguna diarsipkan/diganti
  nama (spec R6).
- Tidak ada `shop_id` baru: satu toko per instalasi tetap berlaku.

## 2. Izin

`src/lib/roles.ts` — modul murni (tanpa DB, aman diimpor klien untuk nav):

```ts
export const ROLES = ['pemilik', 'admin', 'kasir'] as const
export type Role = (typeof ROLES)[number]
export type Area =
  | 'kasir' | 'transaksi' | 'transaksi.void'
  | 'produk' | 'produk.tulis' | 'stok' | 'stok.tulis'
  | 'kas' | 'kasbon' | 'member' | 'laporan'
  | 'pengaturan' | 'pengguna'
export function can(role: Role, area: Area): boolean
```

| Area | pemilik | admin | kasir |
| --- | --- | --- | --- |
| `kasir` | ✓ | ✓ | ✓ |
| `transaksi` | ✓ | ✓ | ✓ |
| `transaksi.void` | ✓ | ✓ | ✗ |
| `produk` (baca) | ✓ | ✓ | ✓ |
| `produk.tulis` | ✓ | ✓ | ✗ |
| `stok` (baca) | ✓ | ✓ | ✓ |
| `stok.tulis` (kulakan/opname) | ✓ | ✓ | ✗ |
| `kas` (entri + tutup buku) | ✓ | ✓ | ✗ |
| `kasbon` | ✓ | ✓ | ✓ |
| `member` | ✓ | ✓ | ✓ |
| `laporan` | ✓ | ✓ | ✗ |
| `pengaturan` | ✓ | ✗ | ✗ |
| `pengguna` | ✓ | ✗ | ✗ |

`stok.tulis` mencakup `createKulakan` dan `adjustStock`; `produk.tulis` mencakup
simpan/arsip/pulihkan produk dan kategori.

## 3. Sesi dan login

- Cookie `tp_session` = `base64url(payload).base64url(hmac)` dengan payload
  `{ v: 2, uid, iat, exp }`. `proxy.ts` tetap hanya memeriksa MAC + `exp`
  (tidak butuh DB, tidak berubah selain menerima `v: 2`).
- `requireSession()` memverifikasi cookie **lalu membaca baris pengguna**
  (`id, nama, role, arsip`) lewat `cache()` per request. Konsekuensi yang
  diinginkan: mengarsipkan atau menurunkan peran berlaku pada request berikutnya,
  bukan 12 jam kemudian. Pengguna terarsip → `endSession()` + redirect `/masuk`.
- Login (`actions/auth.ts`):
  1. `pin_index = hmacSha256(AUTH_SECRET, 'pin:' + pin)` (hex).
  2. `select ... from users where pin_index = $1 and not arsip` → verifikasi
     scrypt `pin_hash`; berhasil → `startSession(uid)`, `last_login_at = now()`.
  3. Jika tidak ada baris: pindai pengguna aktif dengan `pin_index is null`
     (hanya hasil migrasi) dan verifikasi scrypt. Berhasil → isi `pin_index`
     dalam transaksi yang sama dengan `startSession`.
  4. Tidak cocok → pesan generik `PIN salah`; throttle 5/5 menit per IP tetap.
- Membuat/mengganti PIN: hitung `pin_index`; `insert/update` gagal pada indeks
  unik → `PIN_DIPAKAI` (pesan: "PIN itu sudah dipakai pengguna lain.").
- `/setup`: buat `app_settings` + pengguna `pemilik` (nama dari `kasir_nama`)
  dalam satu batch, lalu `startSession`.

## 4. Penegakan

| Lapisan | Fungsi | Perilaku |
| --- | --- | --- |
| Layout `(app)` | `requireSession()` | nav difilter `can(role, item.area)`; label peran di sidebar |
| Halaman | `requireAccess(area)` | `can` gagal → `redirect('/kasir?ditolak=1')` untuk `kasir`, `redirect('/')` untuk peran lain; halaman menampilkan pesan "Peran Anda tidak membuka halaman ini." |
| Action | `requireRole(...roles)` | `AppError('TIDAK_BERHAK')` → `{ ok: false, code: 'TIDAK_BERHAK', error }`, tanpa menulis |
| `/` (dashboard) | `requireAccess('laporan')`? | tidak: dashboard boleh `pemilik`/`admin`; `kasir` → `redirect('/kasir')` |

Pemetaan action → area:

- `sales-void` → `transaksi.void`
- `products` (save/archive/unarchive/kategori) → `produk.tulis`
- `stock` (kulakan/opname) → `stok.tulis`
- `kas` (entri/tutup buku) → `kas`
- `settings` (simpan toko/PPN/struk) → `pengaturan`
- `users` (CRUD/reset PIN/arsip) → `pengguna`
- `sales-checkout`, `kasbon`, `member` → semua peran (kasir butuh)
- `settings.ubahPin` → pengguna yang sedang login (tanpa peran khusus)

## 5. Invarian pengguna

- Minimal satu `pemilik` aktif: arsip/penurunan peran pemilik memakai
  `tp_assert((select count(*) from users where role='pemilik' and not arsip) > 1, 'PEMILIK_TERAKHIR')`
  di batch yang sama dengan update.
- Tidak bisa mengarsipkan diri sendiri (`TIDAK_BISA_ARSIP_SENDIRI`), diperiksa
  dari `uid` sesi.
- Nama unik antar pengguna aktif (indeks parsial) → `NAMA_DIPAKAI`.
- Reset PIN pengguna lain hanya lewat `pengguna`; ganti PIN sendiri lewat
  `/pengaturan` tab Akun (memverifikasi PIN lama).

## 6. Tampilan

Tidak ada perubahan arsitektur: token di `@theme`, shell, dan primitif. Yang
berubah hanya nilai dan kelas. Satu-satunya tambahan struktural adalah baris
pengguna (`top-bar.tsx`) yang menerima `nama` + `role` dari layout, dan nav
sidebar yang menerima `role` untuk memfilter item. `Icon` tidak dipakai lagi di
nav tetapi tetap dipakai di tempat lain (badge, tombol, empty state).

## 7. Risiko dan mitigasi

| Risiko | Mitigasi |
| --- | --- |
| PIN 4 digit mudah ditebak | throttle 5/5 menit per IP + pesan generik + scrypt |
| `pin_index` bocor = PIN diketahui tanpa brute force | HMAC memakai `AUTH_SECRET` (server-only); kolom tidak pernah dikirim ke klien |
| Migrasi tanpa PIN asli | `pin_index` null + backfill saat login pertama; tidak ada reset paksa |
| Peran berubah saat sesi aktif | peran dibaca dari baris setiap request, bukan dari cookie |
| Restyle merusak kasir/print | acceptance khusus (design V8) + uji manual 1024/1280 + print preview |
| Dua pengguna menyimpan PIN bersamaan | indeks unik `pin_index`; pelanggaran → `PIN_DIPAKAI`, bukan dua baris |

## 8. Urutan kerja

1. Skema + `roles.ts` + `users.ts` + sesi v2 + login + `/setup` (ticket 01).
2. Guard halaman/action + nav + tab Pengguna (ticket 02).
3. Token + shell (ticket 03).
4. Sapuan komponen + halaman (ticket 04).
5. Test + verifikasi + docs (ticket 05).
