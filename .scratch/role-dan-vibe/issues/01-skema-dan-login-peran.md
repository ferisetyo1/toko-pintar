# 01 — Skema pengguna, peran, dan login PIN per pengguna

**Status:** done
**Blocked by:** —
**Files owned:** `db/schema.sql`, `src/lib/roles.ts`, `src/lib/users.ts`,
`src/lib/auth.ts`, `src/app/actions/auth.ts`, `src/app/actions/setup.ts`,
`src/app/actions/settings.ts` (hanya bagian ubah PIN), `src/app/(auth)/masuk/**`,
`src/app/setup/**`, `db/setup.mjs` (hanya verifikasi baru)

## Goal

`users` ada, tiga peran bisa login dengan PIN masing-masing, dan sesi membawa
`uid` yang perannya dibaca dari baris pengguna. `architecture.md` §1, §3, §5.

## Scope (in)

- Tabel `users` + indeks parsial (`users_nama_aktif_uniq`,
  `users_pin_index_uniq`, `users_role_aktif_idx`) di `db/schema.sql`, idempoten.
- Migrasi: bila `users` kosong dan `app_settings` ada, sisipkan satu pengguna
  `pemilik` (`nama = kasir_nama`, `pin_hash = app_settings.pin_hash`,
  `pin_index = null`). Idempoten: jalankan dua kali tetap satu baris.
- `src/lib/roles.ts`: `ROLES`, `Role`, `Area`, `can(role, area)`, `canRole`.
- `src/lib/users.ts`: `listUsers`, `getUser`, `findUserByPinIndex`,
  `findMigratedUsers` (pin_index null), `createUser`, `updateUser`,
  `setUserArchived`, `resetUserPin`, `touchLastLogin`, `pinIndexOf(pin)`,
  `pinTaken(pin, exceptId)`. Semua lewat `sql`/`runBatch` seperti modul lain.
- `src/lib/auth.ts`: sesi v2 `{ v:2, uid, iat, exp }`; `startSession(uid)`;
  `requireSession()` mengembalikan `{ uid, nama, role }` hasil baca baris
  (di-`cache()`), pengguna terarsip → `endSession()` + `redirect('/masuk')`;
  `requireRole(...roles)` dan `requireAccess(area)`.
- `actions/auth.ts`: login lewat `pin_index`; fallback pindai `pin_index is null`
  + backfill; `last_login_at`; throttle & pesan generik dipertahankan.
- `actions/setup.ts`: buat `app_settings` + pengguna `pemilik` + sesi, satu batch.
- `actions/settings.ts`: ubah PIN memakai verifikasi PIN lama **dan** menulis
  `users.pin_hash` + `users.pin_index` pengguna aktif (bukan `app_settings`).
- `db/setup.mjs --verify`: tambah pemeriksaan "minimal satu pemilik aktif" dan
  "tidak ada `pin_index` ganda".

## Scope (out)

- Guard per halaman/action (ticket 02).
- UI pengguna di `/pengaturan` (ticket 02).
- Token/warna (ticket 03–04).
- Menghapus `app_settings.pin_hash` (sengaja dipertahankan, ADR 0005).

## Implementation notes

- `pinIndexOf` memakai `createHmac('sha256', AUTH_SECRET).update('pin:' + pin)`,
  keluaran hex. Tidak pernah dikirim ke klien.
- Backfill `pin_index` dan `startSession` berada di satu `runBatch` agar tidak
  ada keadaan "login berhasil tetapi indeks kosong".
- Pelanggaran indeks unik dipetakan ke `PIN_DIPAKAI` lewat `isDbError`.
- Jangan mengubah `proxy.ts` selain menerima `v: 2` (MAC + `exp` sudah cukup).
- `requireSession` membaca baris dengan `select id, nama, role, arsip from users
  where id = $1`; `cache()` dari React agar layout + page berbagi satu query.

## Acceptance

1. `npm run db:setup` pada DB 0.1.0 membuat satu pengguna `pemilik` dengan PIN
   lama; dijalankan dua kali tidak menambah baris.
2. `/setup` pada DB kosong membuat toko + pengguna `pemilik` dan langsung masuk.
3. Login PIN pemilik, admin, dan kasir masing-masing membuka sesi dengan `uid`
   berbeda; PIN yang sama untuk dua pengguna aktif ditolak `PIN_DIPAKAI`.
4. Mengubah PIN lewat tab Akun membuat PIN lama gagal dan PIN baru berhasil.
5. `npx tsc --noEmit`, `npm run lint`, `npm run build` hijau.
6. `npm run db:verify` lulus termasuk dua pemeriksaan baru.

## Tests

- `tests/db/users.test.ts`: migrasi idempoten, login per peran, PIN ganda,
  backfill `pin_index`, arsip → login gagal, reset PIN.
- Manual: `/setup` di database kosong (branch Neon sekali pakai).
