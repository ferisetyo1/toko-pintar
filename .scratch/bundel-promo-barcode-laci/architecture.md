# Architecture — bundel, promo, barcode, laci kas, riwayat member

Tanggal: 2026-12-15 · Masukan: `spec.md`, `design.md` · ADR: 0007

## 1. Skema (`db/schema.sql`, idempoten)

- `products`
  - `barcode text not null default ''` — di-trim; kosong berarti tanpa barcode.
  - `is_bundle boolean not null default false`.
  - Indeks unik parsial:
    `create unique index if not exists products_barcode_aktif_uniq on products (lower(barcode)) where barcode <> '' and not arsip;`
  - `barcode` bukan kunci asing; panjang maks 40 divalidasi di action + check
    `length(barcode) <= 40`.
- `bundle_items (produk_id, komponen_id, qty)`
  - `primary key (produk_id, komponen_id)`, `qty integer check (qty between 1 and 1000)`,
    `produk_id <> komponen_id`, FK ke `products(id)`.
  - Komponen bukan bundel dan bukan arsip divalidasi di SQL batch `saveProduct`
    (bukan constraint, karena status arsip bisa berubah).
- `promos`
  - `id text pk`, `nama text check length(trim) 1..60`, `tipe check in ('persen','nominal')`,
    `nilai integer check nilai > 0`, constraint `persen` ≤ 100,
    `minimal_belanja integer not null default 0 check >= 0`,
    `khusus_member boolean not null default false`,
    `mulai date not null`, `selesai date not null check (selesai >= mulai)`,
    `aktif boolean not null default true`, `created_at`, `updated_at`.
- `sales`
  - `promo_id text references promos(id)`, `promo_nama text not null default ''`,
    `promo_diskon integer not null default 0 check (promo_diskon >= 0)`.
  - Ganti constraint total: `total = subtotal - diskon - promo_diskon + ppn_nominal`,
    `diskon + promo_diskon <= subtotal`. Untuk DB lama: drop constraint lama
    (`sales_total_check`, `sales_diskon_check`) lalu add ulang idempoten lewat
    blok `do $$ ... exception duplicate_object`.
- Upgrade aman: semua kolom baru punya default; baris lama `promo_nama=''`,
  `promo_diskon=0`, `barcode=''`, `is_bundle=false`. Tidak ada backfill yang
  mengubah data.
- `db/setup.mjs`: reset menghapus `bundle_items`, `promos` (dan set
  `sales.promo_id` implisit ikut terhapus karena sales dihapus lebih dulu;
  urutan: `bundle_items`, `promos`, `stock_movements`, ... `products`).
  `--verify` menambah cek: tidak ada bundel tanpa komponen; barcode unik
  aktif; total penjualan cocok dengan `subtotal - diskon - promo_diskon + ppn`.

## 2. Modul dan batas

- `src/lib/promo.ts` — pure, client-safe: tipe `Promo`, `hitungPromo(promo,
  dasar, isMember): number` (0 bila khusus member tanpa member, dasar <
  minimal, dasar ≤ 0; persen `Math.round(dasar * nilai / 100)`; nominal
  `min(nilai, dasar)`), dan tipe `PromoAktif` untuk kasir.
- `src/lib/promos.ts` — server-only: `listPromos`, `getPromo`, `savePromo`,
  `setPromoAktif`, `listPromoAktif(tanggal)` (filter `aktif and tanggal
  between mulai and selesai`).
- `src/lib/products.ts` — `ProductRow` + `barcode`, `isBundle`, `komponen:
  BundleItem[]`, `stok` efektif (turunan untuk bundel). Query daftar/kasir
  memakai subquery `least(floor(coalesce(min(stok/qty))))`; `searchProducts`
  dan `listProducts` cocok nama/SKU/barcode. `SaveProductInput` + `barcode`,
  `isBundle`, `komponen: {komponenId, qty}[]`. Validasi: barcode ≤ 40, unik
  (indeks → `BARCODE_DIPAKAI`), bundel minimal 1 komponen, komponen valid
  non-bundel/non-arsip/bukan diri sendiri/duplikat qty ≥ 1 → `BUNDEL_TIDAK_VALID`.
  Simpan produk + komponen dalam satu batch (`delete from bundle_items` lalu
  insert untuk update). Produk bundel tidak menulis stok awal/ledger; `stok`
  tersimpan 0.
- `src/lib/stock.ts` — `adjustStock` menolak produk bundel
  (`BUNDEL_TIDAK_VALID`); `createKulakan` menolak baris bundel; opname query
  mengecualikan `is_bundle`; `listLowStock` mengecualikan bundel (stok
  turunan dicek di query terpisah atau diabaikan).
- `src/lib/sales-checkout.ts`
  - `SaleTotalsInput` + `promoDiskon?: number`; `computeSaleTotals` menghitung
    `total = subtotal - diskon - promoDiskon + ppn`, PPN dari
    `subtotal - diskon - promoDiskon`, tolak `diskon + promoDiskon > subtotal`.
  - `CreateSaleInput` + `promoId?: string | null`.
  - S1 (sale row SQL): tambah CTE promo:
    validasi promo ada, `aktif`, `tanggal` dalam rentang, `khusus_member` →
    `pelanggan_id is not null`, `minimal_belanja <= subtotal - diskon`;
    hitung `promo_diskon` persen/nominal dibatasi sisa dasar; `tp_assert`
    gagal → `PROMO_TIDAK_BERLAKU`. Snapshot `promo_id`, `promo_nama`,
    `promo_diskon` di `sales`.
  - S3/S4 stok: perluas partisi dari baris penjualan menjadi **komponen**:
    CTE `req` = tiap baris penjualan join `products` → jika `is_bundle`,
    join `bundle_items` (komponen_id, qty = line.qty * bi.qty), else produk
    itu sendiri dengan qty line.qty; agregasi per `komponen_id` (bundel bisa
    berbagi komponen) dengan `ord`; update `products` dengan cek stok per
    komponen; insert movement per komponen (`ref_type='penjualan'`,
    `ref_id=saleId`). S4 assert jumlah movement = jumlah permintaan komponen
    unik, dan semua baris penjualan ada (S5 sudah memeriksa lines).
  - S5 total check: `sales.total = subtotal - diskon - promo_diskon + ppn_nominal`
    dan `diskon + promo_diskon <= subtotal`.
  - Retur `SaleRow` + `promoId`, `promoNama`, `promoDiskon`; `toReceiptSale`
    meneruskan `promoNama`, `promoDiskon`.
- `src/lib/sales-void.ts`
  - S4 memulihkan stok dari `stock_movements` penjualan asli:
    `select produk_id, -qty_delta as qty from stock_movements where ref_type='penjualan' and ref_id=i.id`
    (qty_delta negatif → positif), update `products`, insert movement `void`
    dengan unique index yang sudah ada (satu per produk per sale). Karena
    penjualan non-bundel dan bundel sama-sama menulis movement komponen,
    pemulihan otomatis benar untuk keduanya.
- `src/lib/receipt.ts` — `ReceiptSale` + `promoNama?: string`, `promoDiskon?:
  number`; `receiptLines` menambah baris `Promo <nama>` dengan nominal negatif
  bila `promoDiskon > 0`; `buildEscPos` setelah cut menambahkan drawer kick
  `0x1b, 0x70, 0x00, 0x19, 0xfa` hanya bila `sale.metode === 'tunai'`.
- `src/lib/sales-read.ts` — `SaleDetail` + promo fields; `getSaleDetail`
  membaca kolom promo; `getReceipt` membaca `promo_nama`, `promo_diskon`;
  tambah `listMemberSales(memberId, limit, offset)` (pakai `listSales` dengan
  filter `member` + `from/to` lebar atau query khusus tanpa batas tanggal) dan
  `getMemberSummary` sudah ada di `lib/pelanggan` (`listMembers`/`getMember`?).
- `src/lib/roles.ts` — `Area` + `'promo'` (STAFF).
- `src/lib/db.ts` — ErrorCode + `BARCODE_DIPAKAI`, `BUNDEL_TIDAK_VALID`,
  `PROMO_TIDAK_VALID`, `PROMO_TIDAK_BERLAKU`; constraint map
  `products_barcode_aktif_uniq: 'BARCODE_DIPAKAI'` dan
  `sales_promo_diskon_check`/`sales_diskon_check: 'PROMO_TIDAK_BERLAKU'`
  (diskon manual tetap `DISKON_TERLALU_BESAR` lewat check terpisah).

## 3. Server actions

- `src/app/actions/products.ts`: `saveProduct` menerima `barcode`, `isBundle`,
  `komponen`; memvalidasi barcode ≤ 40, komponen array `{komponenId, qty}`.
- `src/app/actions/promos.ts` (baru): `savePromo`, `setPromoAktif` dengan
  `requireRole('promo')`, validasi field P1.
- `src/app/actions/sales-checkout.ts`: menerima `promoId` (nullable uuid).

## 4. UI

- `src/app/(kasir)/kasir/page.tsx`: produk membawa `barcode`, `isBundle`,
  stok turunan; kirim `promos: PromoAktif[]` aktif hari ini; settings tetap.
- `_components/cart.ts`: `GridProduct` + `barcode`, `isBundle`; `CartState` +
  `promoId: string | null`; `hitungTotals` menerima `promo` opsional dan
  memakai `hitungPromo`; aksi `promo`.
- `register.tsx`: Enter `cariDanTambah` utamakan barcode persis; pemilih promo
  di `CartPanel`; reset promo di `transaksiBaru`; kirim `promoId`.
- `cart-panel.tsx`: baris Promo (pemilih) + baris ringkasan potongan promo.
- `src/app/(app)/produk/...`: `ProductFormValues` + `barcode`, `isBundle`,
  `komponen`; editor komponen di `product-fields.tsx`; halaman produk kirim
  kandidat komponen; detail produk menampilkan daftar komponen/stok turunan.
- `src/app/(app)/promo/page.tsx` + `_components/promo-manager.tsx`: daftar,
  modal tambah/ubah, tombol aktif/nonaktif.
- `src/app/(app)/member/[id]/page.tsx`: profil + ringkasan + daftar transaksi;
  `member-table.tsx` tautan baris ke `/member/[id]`.
- `src/app/(app)/stok/opname/page.tsx` + `opname-form.tsx`: scan barcode
  memfokuskan baris; produk bundel dikecualikan.
- `src/app/(app)/stok/kulakan/page.tsx` + `kulakan-form.tsx`: scan barcode
  menambah baris; produk bundel dikecualikan.
- Sidebar: item `Promo` (area `promo`).

## 5. Keamanan dan integritas

- Semua angka uang dan validasi promo/bundel dihitung di SQL transaction; client
  hanya preview.
- Guard peran server di setiap action/halaman (`requireAccess('promo')` /
  `requireRole('promo')`; produk tulis `requireRole('produk.tulis')`).
- Barcode unik dijaga indeks parsial; bundle komponen dijaga check + validasi
  batch; void idempoten lewat unique index movement void; promo snapshot di
  `sales` membuat struk/detail tidak berubah saat promo diedit.
- Tidak ada dependensi baru.

## 6. Risiko

- Drawer kick tidak bisa diuji hardware di lingkungan ini; diverifikasi lewat
  byte ESC/POS di unit test; pemilik menguji printer/laci nyata (diterima di
  spec L1).
- Barcode keyboard-wedge mengandalkan fokus input; tidak ada decoder kamera.
