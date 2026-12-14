// Void (§9.1): stock comes back per line, the drawer only moves for a cash
// sale, an unpaid kasbon dies with the sale, and a paid one blocks the void.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { lib } from '../helpers/ts.ts'
import type { Checkout, DateMod, KasMod, KasbonMod, VoidMod } from './_types.ts'
import {
  baca,
  bacaSale,
  buatPelanggan,
  buatProduk,
  db,
  dbTest,
  denganKunci,
  stokProduk,
  type Run,
  withCleanup,
} from '../helpers/db.ts'

const key = () => randomUUID()
const tolak = (code: string) => (e: { code?: string }) => {
  assert.equal(e.code, code)
  return true
}

/** Sell then void, in the shapes each test needs. */
async function jual(
  run: Run,
  produk: { produkId: string; qty: number }[],
  o: { metode?: 'tunai' | 'qris' | 'kasbon'; dibayar?: number; pelangganId?: string | null } = {},
) {
  const { createSale } = await lib<Checkout>('sales-checkout')
  const hasil = await denganKunci(() => createSale({
    lines: produk,
    diskonTipe: 'nominal',
    diskonInput: 0,
    metode: o.metode ?? 'tunai',
    dibayar: o.dibayar ?? 100_000,
    pelangganId: o.pelangganId ?? null,
    idempotencyKey: key(),
  }))
  run.sale(hasil.sale.id)
  return hasil
}

async function batalkan(id: string, noStruk: string, alasan = 'Salah input barang pelanggan') {
  const { voidSale } = await lib<VoidMod>('sales-void')
  return denganKunci(() => voidSale({ id, alasan, konfirmasi: noStruk }))
}

dbTest('void restores one masuk per line and posts one kas keluar', async () => {
  const nama = 'void restores one masuk per line and posts one kas keluar'
  await withCleanup(nama, async (run) => {
    const [p1, p2] = [
      await buatProduk(run, { hargaJual: 10_000, stok: 10 }),
      await buatProduk(run, { hargaJual: 25_000, stok: 10 }),
    ]
    const hasil = await jual(run, [
      { produkId: p1, qty: 2 },
      { produkId: p2, qty: 1 },
    ])
    const total = hasil.sale.total
    assert.equal(total, 45_000)

    const setelah = await batalkan(hasil.sale.id, hasil.sale.noStruk)
    assert.equal(setelah.id, hasil.sale.id)

    const isi = await bacaSale(hasil.sale.id)
    assert.equal(isi.sale.status, 'void')
    assert.ok(isi.sale.void_at, 'void_at terisi')
    assert.equal(isi.sale.void_alasan, 'Salah input barang pelanggan')

    const masuk = isi.movements.filter((m: any) => m.ref_type === 'void')
    assert.equal(masuk.length, 2, 'satu masuk per baris')
    assert.deepEqual(masuk.map((m: any) => m.jenis), ['masuk', 'masuk'])
    assert.deepEqual(
      masuk.map((m: any) => m.qty_delta).sort((a: number, b: number) => a - b),
      [1, 2],
    )

    const keluar = isi.kas.filter((k: any) => k.arah === 'keluar')
    assert.equal(keluar.length, 1, 'satu kas keluar untuk void tunai')
    assert.equal(keluar[0].kategori, 'void')
    assert.equal(keluar[0].nominal, total, 'kas keluar = total penjualan tunai')

    const stok = await stokProduk([p1, p2])
    assert.equal(stok[p1].stok, 10, 'stok kembali seperti sebelum jual')
    assert.equal(stok[p2].stok, 10)
  })
})

dbTest('a second void is rejected and stock is not restored twice', async () => {
  const nama = 'a second void is rejected and stock is not restored twice'
  await withCleanup(nama, async (run) => {
    const p = await buatProduk(run, { hargaJual: 10_000, stok: 10 })
    const hasil = await jual(run, [{ produkId: p, qty: 3 }])
    await batalkan(hasil.sale.id, hasil.sale.noStruk)

    await assert.rejects(batalkan(hasil.sale.id, hasil.sale.noStruk), tolak('SUDAH_VOID'))

    const isi = await bacaSale(hasil.sale.id)
    assert.equal(isi.movements.filter((m: any) => m.ref_type === 'void').length, 1, 'satu void per baris')
    assert.equal(isi.kas.filter((k: any) => k.arah === 'keluar').length, 1, 'satu kas keluar')
    assert.equal((await stokProduk([p]))[p].stok, 10, 'stok tidak dipulihkan dua kali')
  })
})

dbTest('void of a non-cash sale restores stock and posts no kas keluar', async () => {
  const nama = 'void of a non-cash sale restores stock and posts no kas keluar'
  await withCleanup(nama, async (run) => {
    const p = await buatProduk(run, { hargaJual: 30_000, stok: 5 })
    const hasil = await jual(run, [{ produkId: p, qty: 2 }], { metode: 'qris', dibayar: 0 })
    await batalkan(hasil.sale.id, hasil.sale.noStruk)

    const isi = await bacaSale(hasil.sale.id)
    assert.equal(isi.sale.status, 'void')
    assert.equal(isi.kas.length, 0, 'qris tidak punya kas masuk maupun kas keluar')
    assert.equal((await stokProduk([p]))[p].stok, 5)
  })
})

dbTest('void is rejected once the kasbon has a payment', async () => {
  const nama = 'void is rejected once the kasbon has a payment'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const { payKasbon } = await lib<KasbonMod>('kasbon')
    const p = await buatProduk(run, { hargaJual: 40_000, stok: 10 })
    const pelanggan = await buatPelanggan(run)
    const hasil = await jual(run, [{ produkId: p, qty: 1 }], {
      metode: 'kasbon',
      dibayar: 10_000,
      pelangganId: pelanggan,
    })
    const kasbonId = (await bacaSale(hasil.sale.id)).kasbons[0].id
    run.kasbon(kasbonId)

    await denganKunci(() =>
      payKasbon({ id: kasbonId, nominal: 5_000, idempotencyKey: key() }),
    )

    await assert.rejects(batalkan(hasil.sale.id, hasil.sale.noStruk), tolak('KASBON_SUDAH_DIBAYAR'))

    const isi = await bacaSale(hasil.sale.id)
    assert.equal(isi.sale.status, 'selesai', 'penjualan tetap hidup')
    assert.equal(isi.kasbons[0].status, 'aktif', 'kasbon tetap aktif')
    assert.equal((await stokProduk([p]))[p].stok, 9, 'stok tidak kembali')
    const [[bayar]] = await baca([
      sql`select count(*)::int as n from kasbon_payments where kasbon_id = ${kasbonId}`,
    ])
    assert.equal(bayar.n, 1)
  })
})

dbTest('void cancels an unpaid kasbon in the same batch', async () => {
  const nama = 'void cancels an unpaid kasbon in the same batch'
  await withCleanup(nama, async (run) => {
    const p = await buatProduk(run, { hargaJual: 40_000, stok: 10 })
    const pelanggan = await buatPelanggan(run)
    const hasil = await jual(run, [{ produkId: p, qty: 1 }], {
      metode: 'kasbon',
      dibayar: 15_000,
      pelangganId: pelanggan,
    })
    const kasbonId = (await bacaSale(hasil.sale.id)).kasbons[0].id
    run.kasbon(kasbonId)

    await batalkan(hasil.sale.id, hasil.sale.noStruk)

    const isi = await bacaSale(hasil.sale.id)
    assert.equal(isi.sale.status, 'void')
    assert.equal(isi.kasbons[0].status, 'batal', 'kasbon tanpa pembayaran dibatalkan')
    assert.equal(isi.kasbons[0].sisa, 25_000, 'sisa tidak diubah, statusnya yang batal')
    const keluar = isi.kas.filter((k: any) => k.arah === 'keluar')
    assert.equal(keluar.length, 0, 'kasbon bukan uang tunai: DP tidak ditarik balik')
    assert.equal(isi.kas.filter((k: any) => k.arah === 'masuk').length, 1)
  })
})

dbTest('void after a close is rejected while the closure row stays unchanged', async () => {
  const nama = 'void after a close is rejected while the closure row stays unchanged'
  await denganKunci(async () => {
    await withCleanup(nama, async (run) => {
      const { sql } = await db()
      const { closeKas } = await lib<KasMod>('kas')
      const { businessDate } = await lib<DateMod>('date')
      const tanggal = businessDate()

      const [[ada]] = await baca([
        sql`select count(*)::int as n from kas_closures where tanggal = ${tanggal}::date`,
      ])
      if (ada.n > 0) {
        // The owner closed today on this branch: nothing to prove without
        // overwriting the shop's own closure.
        run.closure() // no-op, keeps the shape symmetric
        console.log('  dilewati: kas hari ini sudah ditutup pemilik')
        return
      }

      const p = await buatProduk(run, { hargaJual: 10_000, stok: 10 })
      const hasil = await jual(run, [{ produkId: p, qty: 1 }])

      const [[saldo]] = await baca([
        sql`select coalesce(sum(case when arah = 'masuk' then nominal else -nominal end), 0)::bigint as n
              from kas_entries`,
      ])
      // A difference needs an explanation, so this close is legal even if a
      // parallel test wrote a cash row between the read and the insert.
      const closure = await closeKas({
        tanggal,
        dihitung: Number(saldo.n),
        catatan: 'Uji blokir void setelah tutup kas',
      })
      run.closure(tanggal)

      await assert.rejects(batalkan(hasil.sale.id, hasil.sale.noStruk), tolak('SUDAH_DITUTUP'))

      const [closureRows, saleRows] = await baca([
        sql`select tanggal::text as tanggal, saldo_tercatat::text as saldo_tercatat,
                   saldo_fisik::text as saldo_fisik, selisih::text as selisih, catatan
              from kas_closures where tanggal = ${tanggal}::date`,
        sql`select status, void_at from sales where id = ${hasil.sale.id}`,
      ])
      const sesudah = (closureRows as any[])[0]
      const sale = (saleRows as any[])[0]
      assert.equal(sesudah.tanggal, tanggal, 'closure tercatat pada tanggal usaha hari ini')
      assert.equal(sesudah.saldo_tercatat, closure.saldoTercatat, 'saldo_tercatat tidak berubah')
      assert.equal(sesudah.saldo_fisik, closure.saldoFisik, 'saldo_fisik tidak berubah')
      assert.equal(sesudah.selisih, closure.selisih, 'selisih tidak berubah')
      assert.equal(sesudah.catatan, closure.catatan)
      assert.equal(sale.status, 'selesai', 'penjualan tetap selesai')
      assert.equal(sale.void_at, null)
    })
  })
})

dbTest('a voided sale drops out of omzet while its rows remain', async () => {
  const nama = 'a voided sale drops out of omzet while its rows remain'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const p = await buatProduk(run, { hargaJual: 20_000, stok: 10 })
    const hasil = await jual(run, [{ produkId: p, qty: 2 }])
    await batalkan(hasil.sale.id, hasil.sale.noStruk)

    const [omzetRows, barisRows, headerRows] = await baca([
      sql`select coalesce(sum(total), 0)::int as n from sales
           where status = 'selesai' and id = any(${[hasil.sale.id]}::text[])`,
      sql`select count(*)::int as n from sale_lines where sale_id = ${hasil.sale.id}`,
      sql`select status, total from sales where id = ${hasil.sale.id}`,
    ])
    const omzet = (omzetRows as any[])[0]
    const baris = (barisRows as any[])[0]
    const header = (headerRows as any[])[0]
    assert.equal(omzet.n, 0, 'omzet menjumlahkan hanya penjualan selesai')
    assert.equal(baris.n, 1, 'baris penjualan tetap disimpan')
    assert.equal(header.status, 'void')
    assert.equal(header.total, 40_000, 'total tidak dihapus, hanya di-void')
  })
})


