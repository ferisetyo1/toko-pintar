# 02 — Penegakan peran, nav, dan tab Pengguna

**Status:** done
**Blocked by:** 01
**Files owned:** `src/app/(app)/layout.tsx`,
`src/app/(app)/_components/shell/**`, semua `src/app/(app)/**/page.tsx` (satu
baris guard per halaman), `src/app/(kasir)/**`, `src/app/actions/*.ts` (guard),
`src/app/(app)/pengaturan/**`, `src/lib/users.ts` (bagian mutasi pengguna)

## Goal

Peran benar-benar membatasi: nav difilter, URL terlarang dialihkan, action
terlarang tidak menulis apa pun, dan pemilik bisa mengelola pengguna dari
`/pengaturan?tab=pengguna`. `architecture.md` §2, §4, §5.

## Scope (in)

- `(app)/layout.tsx`: pakai `requireSession()` yang mengembalikan `nama` + `role`;
  oper `role` ke `Sidebar`; label peran di kartu toko; `kasir` yang membuka `/`
  dialihkan ke `/kasir`.
- `Sidebar`: item diberi `area`, difilter `can(role, area)`.
- Guard halaman sesuai matriks: `transaksi`/`produk`/`stok`/`kasbon`/`member`
  semua peran (baca), `kas`/`laporan` → `pemilik`+`admin`, `pengaturan` →
  `pemilik`, dashboard → `pemilik`+`admin`.
- Guard action: `sales-void` (`transaksi.void`), `products` (`produk.tulis`),
  `stock` (`stok.tulis`), `kas` (`kas`), `settings` simpan (`pengaturan`),
  `users` baru (`pengguna`). `sales-checkout`, `kasbon`, `member` tetap terbuka.
- Halaman penolakan: `redirect('/kasir?ditolak=1')` untuk peran `kasir`,
  `redirect('/')` untuk peran lain; `/kasir` menampilkan pesan
  "Peran Anda tidak membuka halaman ini." (bukan toast, `role="status"`).
- Tab **Pengguna** di `/pengaturan` (hanya `pemilik`): tabel (avatar inisial,
  nama, peran sebagai pil, terakhir masuk, status arsip), tombol
  `Tambah pengguna`, dialog tambah/ubah (nama, peran, PIN 4–6), aksi
  `Reset PIN`, `Arsipkan`/`Pulihkan`.
- `src/app/actions/users.ts`: `createUser`, `updateUser`, `resetPin`,
  `archiveUser`, `unarchiveUser` — semua `requireRole('pemilik')`, memetakan
  `NAMA_DIPAKAI`, `PIN_DIPAKAI`, `PEMILIK_TERAKHIR`, `TIDAK_BISA_ARSIP_SENDIRI`.
- `SalesDetail`/void: tombol Void disembunyikan untuk `kasir` (server tetap
  menolak, UI hanya tidak menawarkan).

## Scope (out)

- Peran kustom, izin per tombol di luar matriks.
- Audit log terpisah.
- Token/warna (ticket 03–04).

## Implementation notes

- `requireAccess` dipanggil di baris pertama komponen halaman (setelah metadata),
  bukan di layout: layout hanya tahu nav, bukan area tiap anak.
- Jangan memakai `proxy.ts` untuk peran — ia tidak membaca DB (ADR 0005).
- Guard action mengembalikan `{ ok: false, code: 'TIDAK_BERHAK', error: 'Peran
  Anda tidak boleh melakukan ini.' }`, bukan throw yang bocor ke klien.
- Tab Pengguna memakai `Tabs` + `fieldset/legend` seperti tab lain; tabel
  memakai `DataTable` dengan `caption` dan `th scope`.
- `archiveUser`: batch berisi `tp_assert` pemilik terakhir, `tp_assert` bukan
  diri sendiri, lalu `update users set arsip = true`.
- Pemilik yang mengarsipkan pengguna lain tetap melihat namanya di transaksi.

## Acceptance

1. Login kasir → sidebar hanya 6 item; `/laporan`, `/kas`, `/pengaturan` → 307 ke
   `/kasir?ditolak=1` dengan pesan; `/` → `/kasir`.
2. `POST` void dengan sesi kasir → `TIDAK_BERHAK`, `sales.status` tidak berubah.
3. Kasir bisa menjual, menambah member, membayar kasbon; tidak bisa menyimpan
   produk, kulakan, opname, atau entri kas.
4. Pemilik membuka tab Pengguna, menambah kasir, mereset PIN, mengarsipkan;
   mencoba mengarsipkan pemilik terakhir → `PEMILIK_TERAKHIR`.
5. `npm run build`, `npm run lint`, `npm run test` hijau.

## Tests

- `tests/db/users.test.ts` (lanjutan 01): `PEMILIK_TERAKHIR`,
  `TIDAK_BISA_ARSIP_SENDIRI`, `NAMA_DIPAKAI`, arsip → login gagal.
- `tests/calc.test.ts`: matriks `can` lengkap.
- HTTP: login kasir → `GET /laporan` 307; login pemilik → 200.
