# 05 — Verifikasi peran + tampilan, dokumen rilis

**Status:** done
**Blocked by:** 01, 02, 03, 04
**Files owned:** `tests/**`, `README.md`, `CHANGELOG.md`,
`.scratch/role-dan-vibe/**` (status), `docs/quality-audit/**`

## Goal

Peran terbukti di server, tampilan terbukti di browser, dan rilis tercatat.

## Scope (in)

- `tests/db/users.test.ts`: migrasi idempoten, login per peran, `PIN_DIPAKAI`,
  `NAMA_DIPAKAI`, `PEMILIK_TERAKHIR`, `TIDAK_BISA_ARSIP_SENDIRI`, backfill
  `pin_index`, arsip → login gagal, reset PIN.
- `tests/calc.test.ts`: matriks `can` 3×13 + `canRole`.
- `tests/http/roles.test.ts`: login PIN kasir → `/laporan` 307 → `/kasir`;
  login pemilik → `/pengaturan?tab=pengguna` 200; `POST` void sebagai kasir →
  `TIDAK_BERHAK`. Skip eksplisit tanpa `BASE_URL`/`TEST_PIN_*`.
- `README.md`: bagian Peran (tabel izin), cara membuat pengguna pertama, dan
  catatan bahwa PIN lama otomatis jadi pemilik.
- `CHANGELOG.md`: entri `0.2.0` — peran + tampilan baru.
- `docs/quality-audit/2026-12-15-role-vibe.md`: hasil audit spec (stage 6) dan
  ringkasan review stage 8.

## Scope (out)

- Fitur baru. Temuan yang butuh fitur dicatat sebagai ticket lanjutan.

## Acceptance

1. `npm run test` tanpa DB: kalkulasi + matriks peran lulus, sisanya skip.
2. Dengan DB: semua suite lulus, `v_stok_rekonsiliasi` selisih 0, jumlah baris
   kembali seperti sebelum suite.
3. `npm run db:verify` lulus termasuk pemeriksaan pengguna.
4. `npm run build`, `npm run lint` hijau.
5. README + CHANGELOG menyebut peran, migrasi PIN, dan tampilan baru.

## Tests

- Semua perintah di atas, dua kali untuk suite DB (idempoten).
- Manual: login tiga peran, satu penjualan sebagai kasir, print struk.
