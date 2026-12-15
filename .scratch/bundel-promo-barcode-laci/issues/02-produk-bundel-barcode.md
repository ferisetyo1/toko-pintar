# 02 — Produk: barcode dan bundel

Status: done

- `src/lib/products.ts`: barcode/bundel/komponen, stok turunan bundel,
  pencarian barcode, validasi bundel dan barcode unik.
- `src/app/actions/products.ts`: parse field baru.
- Form produk (`product-fields.tsx`, create/edit): barcode, toggle bundel,
  editor komponen, kotak stok turunan; halaman produk mengirim kandidat
  komponen non-bundel.
- `src/lib/stock.ts`: tolak opname/kulakan untuk produk bundel.

Acceptance: barcode unik aktif; bundel minimal satu komponen; stok turunan
tampil di produk dan kasir.
