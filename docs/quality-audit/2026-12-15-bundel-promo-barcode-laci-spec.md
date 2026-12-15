# Quality audit — spec checkpoint 0.5.0 (bundel, promo, barcode, laci, riwayat member)

Tanggal: 2026-12-15 · Stage: 6 (spec checkpoint, dikompresi)

## Lingkup

Spec `.scratch/bundel-promo-barcode-laci/spec.md` ditinjau terhadap
`discovery.md`, `design.md`, `architecture.md`, dan ADR 0007 sebelum
implementasi.

## Temuan dan keputusan

1. **Drawer kick tidak dapat diuji hardware** — tidak ada printer/laci nyata di
   lingkungan pengembangan. Mitigasi: byte ESC/POS diuji di unit test; risiko
   hardware diterima pemilik (spec L1, ADR 0007).
2. **Barcode kamera di luar lingkup** — spec menyatakan keyboard-wedge; tidak
   ada dependensi baru. Risiko: pengguna tanpa scanner mengetik manual.
3. **Void memulihkan komponen dari movement penjualan** — menggantikan
   pemulihan dari `sale_lines` agar bundel benar; unique index void yang ada
   tetap menjaga idempotensi.
4. **Promo member tanpa member** — dicegah di UI (opsi disabled) dan SQL
   (`PROMO_TIDAK_BERLAKU`).

## Gate

Stage 6 dikompresi (review mandiri, bukan reviewer terpisah) dengan risiko
tercatat di atas. Tidak ada blocker terhadap implementasi.
