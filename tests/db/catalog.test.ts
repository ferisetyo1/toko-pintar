// Catalog 0.5.0: barcode uniqueness/search, bundle save/derived stock, bundle
// sale decomposition and void restore, bundle guards on opname/kulakan.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { lib } from '../helpers/ts.ts'
import type { Checkout, ProductsMod, StockMod, VoidMod } from './_types.ts'
import {
  baca,
  bacaSale,
  buatProduk,
  db,
  dbTest,
  denganKunci,
  stokProduk,
  withCleanup,
} from '../helpers/db.ts'

const key = () => randomUUID()
const sku = () => `BC-${randomUUID().slice(0, 8).toUpperCase()}`
const tolak = (code: string) => (e: { code?: string }) => {
  assert.equal(e.code, code)
  return true
}

async function produkMod() {
  return lib<ProductsMod>('products')
}

dbTest('barcode is trimmed, unique among active products (case-insensitive), and searchable', async () => {
  const nama = 'barcode is trimmed, unique among active products (case-insensitive), and searchable'
  await withCleanup(nama, async (run) => {
    const { saveProduct, setProductArchived, listProducts, searchProducts } = await produkMod()
    const barcode = `899${randomUUID().slice(0, 6)}`
    const p = await saveProduct({
      sku: sku(),
      nama: 'Produk Barcode Uji',
      barcode: `  ${barcode}  `,
      kategoriId: null,
      satuan: 'pcs',
      hargaJual: 10_000,
      hargaModal: 6_000,
      stokMinimum: 0,
      stokAwal: 5,
    })
    run.produk(p.id)
    assert.equal(p.barcode, barcode, 'barcode di-trim')

    await assert.rejects(
      () =>
        saveProduct({
          sku: sku(),
          nama: 'Produk Barcode Ganda',
          barcode: barcode.toUpperCase(),
          kategoriId: null,
          satuan: 'pcs',
          hargaJual: 10_000,
          hargaModal: 6_000,
          stokMinimum: 0,
          stokAwal: 1,
        }),
      tolak('BARCODE_DIPAKAI'),
    )

    const list = await listProducts({ q: barcode, limit: 20, offset: 0 })
    assert.ok(list.rows.some((r) => r.id === p.id), 'list menemukan lewat barcode')
    const cari = await searchProducts(barcode)
    assert.ok(cari.some((r) => r.id === p.id), 'typeahead kasir menemukan lewat barcode')

    await setProductArchived(p.id, true)
    const p2 = await saveProduct({
      sku: sku(),
      nama: 'Produk Barcode Pengganti',
      barcode,
      kategoriId: null,
      satuan: 'pcs',
      hargaJual: 12_000,
      hargaModal: 7_000,
      stokMinimum: 0,
      stokAwal: 1,
    })
    run.produk(p2.id)
    assert.equal(p2.barcode, barcode, 'barcode produk arsip boleh dipakai lagi')

    await assert.rejects(
      () =>
        saveProduct({
          sku: sku(),
          nama: 'Barcode Terlalu Panjang',
          barcode: 'x'.repeat(41),
          kategoriId: null,
          satuan: 'pcs',
          hargaJual: 1_000,
          hargaModal: 0,
          stokMinimum: 0,
        }),
      tolak('VALIDASI'),
    )
  })
})

dbTest('bundle save derives stock from components and rejects invalid bundles', async () => {
  const nama = 'bundle save derives stock from components and rejects invalid bundles'
  await withCleanup(nama, async (run) => {
    const { saveProduct, getProduct, listProducts } = await produkMod()
    const { listLowStock, adjustStock, createKulakan } = await lib<StockMod>('stock')
    const a = await buatProduk(run, { nama: 'Komponen A', stok: 10 })
    const b = await buatProduk(run, { nama: 'Komponen B', stok: 5 })

    await assert.rejects(
      () =>
        saveProduct({
          sku: sku(),
          nama: 'Bundel Kosong',
          kategoriId: null,
          satuan: 'paket',
          hargaJual: 25_000,
          hargaModal: 15_000,
          stokMinimum: 0,
          isBundle: true,
          komponen: [],
        }),
      tolak('BUNDEL_TIDAK_VALID'),
    )

    const barcodeBundel = `BND-${randomUUID().slice(0, 6)}`
    const bundle = await saveProduct({
      sku: sku(),
      nama: 'Paket Hemat Uji',
      barcode: barcodeBundel,
      kategoriId: null,
      satuan: 'paket',
      hargaJual: 30_000,
      hargaModal: 20_000,
      stokMinimum: 10,
      isBundle: true,
      komponen: [
        { komponenId: a, qty: 2 },
        { komponenId: b, qty: 1 },
      ],
      stokAwal: 99,
    })
    run.produk(bundle.id)

    const { sql } = await db()
    const [stored] = await baca([sql`select stok, is_bundle from products where id = ${bundle.id}`])
    assert.equal((stored as any[])[0].stok, 0, 'stok bundel tersimpan tetap 0')
    assert.equal((stored as any[])[0].is_bundle, true)
    assert.equal(bundle.stok, 5, 'stok turunan min(floor(10/2)=5, 5)=5')
    assert.equal(bundle.komponen.length, 2)
    assert.equal(bundle.barcode, barcodeBundel)
    assert.equal((await getProduct(bundle.id))?.stok, 5)

    const list = await listProducts({ q: 'Paket Hemat Uji', limit: 10, offset: 0 })
    const row = list.rows.find((r) => r.id === bundle.id)
    assert.ok(row, 'bundel muncul di daftar')
    assert.equal(row!.stok, 5)
    assert.equal(row!.isBundle, true)

    const low = await listLowStock(100)
    assert.ok(!low.some((p) => p.id === bundle.id), 'bundel tidak masuk daftar stok rendah')

    await assert.rejects(
      () =>
        saveProduct({
          sku: sku(),
          nama: 'Bundel dari Bundel',
          kategoriId: null,
          satuan: 'paket',
          hargaJual: 30_000,
          hargaModal: 20_000,
          stokMinimum: 0,
          isBundle: true,
          komponen: [{ komponenId: bundle.id, qty: 1 }],
        }),
      tolak('BUNDEL_TIDAK_VALID'),
    )

    await assert.rejects(
      () => adjustStock({ produkId: bundle.id, counted: 5, keterangan: 'Opname bundel harus tolak' }),
      tolak('BUNDEL_TIDAK_VALID'),
    )
    await assert.rejects(
      () =>
        createKulakan({
          lines: [{ produkId: bundle.id, qty: 1, hargaSatuan: 10_000 }],
          catatan: 'Kulakan bundel harus tolak',
          idempotencyKey: key(),
        }),
      tolak('BUNDEL_TIDAK_VALID'),
    )
  })
})

dbTest('selling a bundle decrements components, blocks short stock, and void restores them', async () => {
  const nama = 'selling a bundle decrements components, blocks short stock, and void restores them'
  await withCleanup(nama, async (run) => {
    const { saveProduct, getProduct } = await produkMod()
    const { createSale } = await lib<Checkout>('sales-checkout')
    const { voidSale } = await lib<VoidMod>('sales-void')

    const a = await buatProduk(run, { nama: 'Komponen A', hargaJual: 10_000, stok: 10 })
    const b = await buatProduk(run, { nama: 'Komponen B', hargaJual: 5_000, stok: 5 })
    const bundle = await saveProduct({
      sku: sku(),
      nama: 'Bundel Jual Uji',
      kategoriId: null,
      satuan: 'paket',
      hargaJual: 30_000,
      hargaModal: 20_000,
      stokMinimum: 0,
      isBundle: true,
      komponen: [
        { komponenId: a, qty: 2 },
        { komponenId: b, qty: 1 },
      ],
    })
    run.produk(bundle.id)
    assert.equal(bundle.stok, 5)

    const hasil = await denganKunci(() =>
      createSale({
        lines: [{ produkId: bundle.id, qty: 2 }],
        diskonTipe: 'nominal',
        diskonInput: 0,
        metode: 'tunai',
        dibayar: 100_000,
        idempotencyKey: key(),
      }),
    )
    run.sale(hasil.sale.id)
    assert.equal(hasil.sale.subtotal, 60_000, 'baris menjual harga bundel')
    assert.equal(hasil.lines.length, 1)
    assert.equal(hasil.lines[0].produkId, bundle.id)

    const isi = await bacaSale(hasil.sale.id)
    const keluar = isi.movements.filter((m: any) => m.jenis === 'keluar')
    assert.equal(keluar.length, 2, 'satu keluar per komponen, bukan per bundel')
    assert.deepEqual(
      keluar.map((m: any) => [m.produk_id, m.qty_delta]).sort(),
      [
        [a, -4],
        [b, -2],
      ].sort(),
    )
    assert.ok(!keluar.some((m: any) => m.produk_id === bundle.id))
    const stok = await stokProduk([a, b])
    assert.equal(stok[a].stok, 6)
    assert.equal(stok[b].stok, 3)
    assert.equal(stok[a].stok, stok[a].ledger)
    assert.equal(stok[b].stok, stok[b].ledger)
    assert.equal((await getProduct(bundle.id))?.stok, 3, 'stok turunan ikut turun')

    await assert.rejects(
      () =>
        denganKunci(() =>
          createSale({
            lines: [{ produkId: bundle.id, qty: 4 }],
            diskonTipe: 'nominal',
            diskonInput: 0,
            metode: 'tunai',
            dibayar: 200_000,
            idempotencyKey: key(),
          }),
        ),
      tolak('STOK_KURANG'),
    )
    assert.equal((await getProduct(bundle.id))?.stok, 3, 'stok gagal tidak berubah')

    await voidSale({ id: hasil.sale.id, alasan: 'uji void bundel', konfirmasi: hasil.sale.noStruk })
    const pulih = await stokProduk([a, b])
    assert.equal(pulih[a].stok, 10)
    assert.equal(pulih[b].stok, 5)
    assert.equal(pulih[a].stok, pulih[a].ledger)
    assert.equal(pulih[b].stok, pulih[b].ledger)
    assert.equal((await getProduct(bundle.id))?.stok, 5, 'stok turunan pulih')
    const [voidRows] = await baca([
      (await db()).sql`select produk_id, qty_delta from stock_movements
                       where ref_type = 'void' and ref_id = ${hasil.sale.id} order by produk_id`,
    ])
    assert.equal((voidRows as any[]).length, 2)
    assert.deepEqual(
      (voidRows as any[]).map((m) => m.qty_delta).sort((x, y) => x - y),
      [2, 4],
    )
  })
})
