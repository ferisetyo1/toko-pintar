# 03 — Verifikasi, review, dan rilis 0.4.0

**Status:** done
**Blocked by:** 01, 02
**Files owned:** `docs/quality-audit/2026-12-15-login-dua-panel.md`,
`CHANGELOG.md`, `README.md`, `.scratch/login-dua-panel/issues/*.md`

## Goal

Jalankan quality gate stage 6 dan 8, perbaiki temuan, perbarui dokumentasi rilis.

## Acceptance

1. Audit spec (stage 6) dan review stage 8 (code, UI, aksesibilitas) tercatat
   dengan bukti perintah/berkas.
2. Temuan Critical/High = 0 atau tertutup dengan perbaikan terverifikasi.
3. `CHANGELOG.md` memuat 0.4.0; status tiket `done`.
4. `npm run lint`, `npm run build`, `npm test` hijau setelah perbaikan.

## Tests

- Jalankan ketiga perintah di atas dan catat keluaran nyata.
- Verifikasi ulang HTTP + Puppeteer setelah perbaikan review.
