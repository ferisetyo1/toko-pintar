# 04 — Halaman /promo, riwayat member, scan opname/kulakan

Status: done

- `src/app/actions/promos.ts`: save/set aktif dengan guard `promo`.
- `src/app/(app)/promo/page.tsx` + komponen manajer: daftar, modal, status,
  aktif/nonaktif; sidebar item Promo.
- `src/app/(app)/member/[id]/page.tsx`: profil, ringkasan, riwayat transaksi
  (termasuk void), 404 bila tidak ada; tabel member menaut ke sini.
- Opname + kulakan: input scan barcode (Enter memilih/menambah produk);
  produk bundel dikecualikan.

Acceptance: /promo CRUD berfungsi; /member/[id] menampilkan riwayat; scan
barcode di opname/kulakan memilih produk; tanpa regresi mobile 390px.
