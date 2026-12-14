// Kulakan: n `masuk` movements under one ref, the last cost refreshed on the
// product, and exactly one kas `keluar` computed from the movements themselves.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { lib } from '../helpers/ts.ts'
import type { StockMod } from './_types.ts'
import { baca, buatProduk, db, dbTest, stokProduk, withCleanup } from '../helpers/db.ts'

const key = () => randomUUID()

dbTest('kulakan posts one masuk per line, refreshes the cost, and posts one kas keluar', async () => {
  const nama = 'kulakan posts one masuk per line, refreshes the cost, and posts one kas keluar'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const { createKulakan } = await lib<StockMod>('stock')
    const [p1, p2] = [
      await buatProduk(run, { hargaModal: 6_000, stok: 10 }),
      await buatProduk(run, { hargaModal: 6_000, stok: 10 }),
    ]

    const hasil = await createKulakan({
      lines: [
        { produkId: p1, qty: 5, hargaSatuan: 7_000 },
        { produkId: p2, qty: 2, hargaSatuan: 4_000 },
      ],
      catatan: 'Kulakan uji',
      idempotencyKey: key(),
    })
    run.ref(hasil.kulakanId)
    assert.equal(hasil.total, 43_000, 'total kulakan = Σ qty × harga')

    const [movRows, kasRows, produkRows] = await baca([
      sql`select produk_id, jenis, qty_delta, stok_setelah, harga_modal_satuan, ref_type
            from stock_movements where ref_type = 'kulakan' and ref_id = ${hasil.kulakanId}
           order by produk_id`,
      sql`select arah, kategori, nominal, ref_type, ref_id from kas_entries where ref_id = ${hasil.kulakanId}`,
      sql`select id, stok, harga_modal from products where id = any(${[p1, p2]}::text[]) order by id`,
    ])

    assert.equal((movRows as any[]).length, 2, 'satu masuk per baris kulakan')
    const m1 = (movRows as any[]).find((m: any) => m.produk_id === p1)
    const m2 = (movRows as any[]).find((m: any) => m.produk_id === p2)
    assert.equal(m1.jenis, 'masuk')
    assert.equal(m1.qty_delta, 5)
    assert.equal(m1.harga_modal_satuan, 7_000)
    assert.equal(m2.qty_delta, 2)
    assert.equal(m2.harga_modal_satuan, 4_000)

    assert.equal((kasRows as any[]).length, 1, 'tepat satu kas keluar per kulakan')
    const kas = (kasRows as any[])[0]
    assert.equal(kas.arah, 'keluar')
    assert.equal(kas.kategori, 'kulakan')
    assert.equal(kas.nominal, 43_000, 'kas keluar = Σ qty × harga beli')

    const produk = Object.fromEntries((produkRows as any[]).map((r: any) => [r.id, r]))
    assert.equal(produk[p1].stok, 15, 'stok bertambah sebesar qty kulakan')
    assert.equal(produk[p1].harga_modal, 7_000, 'harga modal terakhir dipakai')
    assert.equal(produk[p2].stok, 12)
    assert.equal(produk[p2].harga_modal, 4_000)

    const stok = await stokProduk([p1, p2])
    assert.equal(stok[p1].stok, stok[p1].ledger)
    assert.equal(stok[p2].stok, stok[p2].ledger)
  })
})

dbTest('replaying a kulakan key posts one kas keluar and one set of movements', async () => {
  const nama = 'replaying a kulakan key posts one kas keluar and one set of movements'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const { createKulakan } = await lib<StockMod>('stock')
    const p = await buatProduk(run, { hargaModal: 6_000, stok: 10 })
    const k = key()
    const input = {
      lines: [{ produkId: p, qty: 5, hargaSatuan: 7_000 }],
      catatan: 'Kulakan ganda',
      idempotencyKey: k,
    }

    const pertama = await createKulakan(input)
    run.ref(pertama.kulakanId)
    await assert.rejects(createKulakan(input), (e: { code?: string }) => {
      assert.equal(e.code, 'DUPLIKAT', 'kunci kulakan yang sama ditolak')
      return true
    })

    const [kasRows, movRows, produkRows] = await baca([
      sql`select count(*)::int as n, coalesce(sum(nominal), 0)::int as total
            from kas_entries where idempotency_key = ${k}`,
      sql`select count(*)::int as n from stock_movements
           where ref_type = 'kulakan' and ref_id = ${pertama.kulakanId}`,
      sql`select stok from products where id = ${p}`,
    ])
    assert.equal((kasRows as any[])[0].n, 1, 'kas kulakan diposting sekali')
    assert.equal((kasRows as any[])[0].total, 35_000)
    assert.equal((movRows as any[])[0].n, 1, 'pergerakan stok tidak bertambah')
    assert.equal((produkRows as any[])[0].stok, 15, 'stok bertambah tepat sekali')
    assert.equal((await stokProduk([p]))[p].stok, 15)
  })
})
