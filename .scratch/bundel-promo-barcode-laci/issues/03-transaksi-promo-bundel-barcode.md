# 03 — Transaksi: jual bundel, promo, scan barcode, void, struk, laci

Status: done

- `src/lib/sales-checkout.ts`: dekomposisi komponen bundel di SQL, validasi dan
  perhitungan promo di SQL, snapshot promo, `computeSaleTotals` + `promoDiskon`.
- `src/lib/sales-void.ts`: pulihkan stok dari movement `penjualan`.
- `src/lib/receipt.ts`: baris promo; drawer kick ESC/POS untuk `tunai`.
- `src/lib/sales-read.ts`: field promo di detail dan struk;
  `listMemberSales`.
- `src/app/actions/sales-checkout.ts`: terima `promoId`.
- Kasir: scan barcode persis di Enter, badge bundel, pemilih promo, ringkasan
  promo, kirim `promoId`.

Acceptance: jual bundel mengurangi komponen; stok kurang ditolak; void
memulihkan komponen; promo tervalidasi server; struk menampilkan promo;
ESC/POS tunai berisi drawer kick, non-tunai tidak.
