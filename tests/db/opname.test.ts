// Opname: one absolute count becomes one `koreksi` movement whose delta is
// `counted − cached`, and no movement at all when the count agrees.
import assert from 'node:assert/strict'
import { lib } from '../helpers/ts.ts'
import type { StockMod } from './_types.ts'
import { baca, buatProduk, db, dbTest, stokProduk, withCleanup } from '../helpers/db.ts'

dbTest('opname writes one koreksi whose delta is the counted minus the cached stock', async () => {
  const nama = 'opname writes one koreksi whose delta is the counted minus the cached stock'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const { adjustStock } = await lib<StockMod>('stock')
    const p = await buatProduk(run, { stok: 10 })

    const kurang = await adjustStock({
      produkId: p,
      counted: 7,
      keterangan: 'Hitung ulang rak',
      actor: 'uji',
    })
    assert.equal(kurang.delta, -3, 'delta = counted − stok')

    const [movRows, produkRows] = await baca([
      sql`select jenis, qty_delta, stok_setelah, ref_type, keterangan from stock_movements
           where produk_id = ${p} and ref_type = 'opname' order by created_at`,
      sql`select stok from products where id = ${p}`,
    ])
    const mov = movRows as any[]
    assert.equal(mov.length, 1, 'satu koreksi per opname')
    assert.equal(mov[0].jenis, 'koreksi')
    assert.equal(mov[0].qty_delta, -3)
    assert.equal(mov[0].stok_setelah, 7, 'stok_setelah adalah hasil hitung fisik')
    assert.equal(mov[0].keterangan, 'Hitung ulang rak')
    assert.equal((produkRows as any[])[0].stok, 7, 'cache mengikuti hitung fisik')

    const lebih = await adjustStock({ produkId: p, counted: 9, keterangan: 'Koreksi naik', actor: 'uji' })
    assert.equal(lebih.delta, 2, 'koreksi bisa menambah')
    const stok = await stokProduk([p])
    assert.equal(stok[p].stok, 9)
    assert.equal(stok[p].stok, stok[p].ledger)
  })
})

dbTest('opname writes no movement when the count matches the cache', async () => {
  const nama = 'opname writes no movement when the count matches the cache'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const { adjustStock } = await lib<StockMod>('stock')
    const p = await buatProduk(run, { stok: 10 })

    const sama = await adjustStock({ produkId: p, counted: 10, keterangan: 'Cocok', actor: 'uji' })
    assert.equal(sama.delta, 0)

    const [movRows, produkRows] = await baca([
      sql`select count(*)::int as n from stock_movements where produk_id = ${p} and ref_type = 'opname'`,
      sql`select stok from products where id = ${p}`,
    ])
    assert.equal((movRows as any[])[0].n, 0, 'selisih nol tidak menulis baris ledger')
    assert.equal((produkRows as any[])[0].stok, 10)
  })
})
