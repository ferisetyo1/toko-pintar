// Promo 0.5.0: CRUD/validation, active-today read, server-validated promo
// discount at checkout (percent, nominal cap, member-only, minimum, window),
// snapshot columns, and parity with computeSaleTotals.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { lib } from '../helpers/ts.ts'
import type { Checkout, DateMod, PromosMod } from './_types.ts'
import {
  bacaSale,
  buatPelanggan,
  buatProduk,
  dbTest,
  denganKunci,
  stokProduk,
  withCleanup,
  withPengaturan,
} from '../helpers/db.ts'

const key = () => randomUUID()
const tolak = (code: string) => (e: { code?: string }) => {
  assert.equal(e.code, code)
  return true
}

await lib<DateMod>('date')
const { businessDate, addDays } = await lib<DateMod>('date')

async function buatPromo(
  run: { promo: (...id: string[]) => void },
  over: Partial<{
    nama: string
    tipe: 'persen' | 'nominal'
    nilai: number
    minimalBelanja: number
    khususMember: boolean
    mulai: string
    selesai: string
    aktif: boolean
  }> = {},
) {
  const { savePromo } = await lib<PromosMod>('promos')
  const today = businessDate()
  const p = await savePromo({
    nama: `Promo Uji ${randomUUID().slice(0, 6)}`,
    tipe: 'persen',
    nilai: 10,
    minimalBelanja: 0,
    khususMember: false,
    mulai: today,
    selesai: today,
    aktif: true,
    ...over,
  })
  run.promo(p.id)
  return p
}

async function jual(input: any) {
  const { createSale } = await lib<Checkout>('sales-checkout')
  return denganKunci(() => createSale(input))
}

dbTest('promo CRUD validates fields and toggles active state', async () => {
  const nama = 'promo CRUD validates fields and toggles active state'
  await withCleanup(nama, async (run) => {
    const { savePromo, getPromo, setPromoAktif } = await lib<PromosMod>('promos')
    const today = businessDate()
    const p = await buatPromo(run, { nama: 'Promo Validasi', tipe: 'nominal', nilai: 5_000, minimalBelanja: 20_000 })

    assert.equal(p.nama, 'Promo Validasi')
    assert.equal(p.tipe, 'nominal')
    assert.equal(p.nilai, 5_000)
    assert.equal(p.aktif, true)

    const updated = await savePromo({
      id: p.id,
      nama: 'Promo Validasi Ubah',
      tipe: 'persen',
      nilai: 15,
      minimalBelanja: 0,
      khususMember: true,
      mulai: today,
      selesai: addDays(today, 3),
      aktif: true,
    })
    assert.equal(updated.nama, 'Promo Validasi Ubah')
    assert.equal(updated.tipe, 'persen')
    assert.equal(updated.nilai, 15)
    assert.equal(updated.khususMember, true)
    assert.equal((await getPromo(p.id))?.selesai, addDays(today, 3))

    await assert.rejects(
      () =>
        savePromo({
          nama: 'Persen Kebesaran',
          tipe: 'persen',
          nilai: 150,
          minimalBelanja: 0,
          khususMember: false,
          mulai: today,
          selesai: today,
          aktif: true,
        }),
      tolak('PROMO_TIDAK_VALID'),
    )
    await assert.rejects(
      () =>
        savePromo({
          nama: 'Tanggal Terbalik',
          tipe: 'nominal',
          nilai: 1_000,
          minimalBelanja: 0,
          khususMember: false,
          mulai: addDays(today, 1),
          selesai: today,
          aktif: true,
        }),
      tolak('PROMO_TIDAK_VALID'),
    )

    await setPromoAktif(p.id, false)
    assert.equal((await getPromo(p.id))?.aktif, false)
    await setPromoAktif(p.id, true)
    assert.equal((await getPromo(p.id))?.aktif, true)
    await assert.rejects(() => setPromoAktif(randomUUID(), true), tolak('PROMO_TIDAK_VALID'))
  })
})

dbTest('listPromoAktif returns only active promos whose window covers the business date', async () => {
  const nama = 'listPromoAktif returns only active promos whose window covers the business date'
  await withCleanup(nama, async (run) => {
    const { listPromoAktif } = await lib<PromosMod>('promos')
    const today = businessDate()
    const inWindow = await buatPromo(run, { nama: 'Hari Ini' })
    const memberOnly = await buatPromo(run, { nama: 'Khusus Member', khususMember: true })
    const expired = await buatPromo(run, {
      nama: 'Kemarin',
      mulai: addDays(today, -1),
      selesai: addDays(today, -1),
    })
    const future = await buatPromo(run, {
      nama: 'Besok',
      mulai: addDays(today, 1),
      selesai: addDays(today, 1),
    })
    const inactive = await buatPromo(run, { nama: 'Nonaktif', aktif: false })

    const aktif = await listPromoAktif(today)
    const ids = aktif.map((p) => p.id)
    assert.ok(ids.includes(inWindow.id))
    assert.ok(ids.includes(memberOnly.id))
    assert.ok(!ids.includes(expired.id), 'kedaluwarsa tidak aktif')
    assert.ok(!ids.includes(future.id), 'belum mulai tidak aktif')
    assert.ok(!ids.includes(inactive.id), 'nonaktif tidak muncul')
    const m = aktif.find((p) => p.id === memberOnly.id)
    assert.equal(m?.khususMember, true)
    assert.ok(m && !('mulai' in m), 'slice kasir tanpa tanggal')
  })
})

dbTest('percent promo applies on subtotal minus manual discount and snapshots on the sale', async () => {
  const nama = 'percent promo applies on subtotal minus manual discount and snapshots on the sale'
  await withCleanup(nama, async (run) => {
    const { computeSaleTotals } = await lib<Checkout>('sales-checkout')
    const p = await buatProduk(run, { hargaJual: 10_000, stok: 10 })
    const promo = await buatPromo(run, { tipe: 'persen', nilai: 10 })

    const hasil = await jual({
      lines: [{ produkId: p, qty: 2 }],
      diskonTipe: 'nominal',
      diskonInput: 1_000,
      promoId: promo.id,
      metode: 'tunai',
      dibayar: 50_000,
      idempotencyKey: key(),
    })
    run.sale(hasil.sale.id)

    const isi = await bacaSale(hasil.sale.id)
    assert.equal(isi.sale.subtotal, 20_000)
    assert.equal(isi.sale.diskon, 1_000)
    assert.equal(isi.sale.promo_id, promo.id)
    assert.equal(isi.sale.promo_nama, promo.nama)
    assert.equal(isi.sale.promo_diskon, 1_900, '10% dari (20.000 − 1.000)')
    assert.equal(isi.sale.total, 17_100)
    assert.equal(isi.kas.length, 1)
    assert.equal(isi.kas[0].nominal, 17_100, 'kas menerima total setelah promo')

    const hitung = computeSaleTotals({
      subtotal: 20_000,
      diskonTipe: 'nominal',
      diskonInput: 1_000,
      promoDiskon: 1_900,
      ppnAktif: false,
      ppnPersen: 0,
    })
    assert.equal(isi.sale.total, hitung.total, 'SQL = computeSaleTotals')

    const { getSaleDetail, getReceipt } = await lib<typeof import('../../src/lib/sales-read.ts')>('sales-read')
    const detail = await getSaleDetail(hasil.sale.id)
    assert.equal(detail?.promoNama, promo.nama)
    assert.equal(detail?.promoDiskon, 1_900)
    const struk = await getReceipt(hasil.sale.id)
    assert.equal(struk?.sale.promoNama, promo.nama)
    assert.equal(struk?.sale.promoDiskon, 1_900)
  })
})

dbTest('nominal promo is capped at the base and total can reach zero without debt', async () => {
  const nama = 'nominal promo is capped at the base and total can reach zero without debt'
  await withCleanup(nama, async (run) => {
    const p = await buatProduk(run, { hargaJual: 20_000, stok: 5 })
    const promo = await buatPromo(run, { tipe: 'nominal', nilai: 25_000 })

    const hasil = await jual({
      lines: [{ produkId: p, qty: 1 }],
      diskonTipe: 'nominal',
      diskonInput: 0,
      promoId: promo.id,
      metode: 'tunai',
      dibayar: 0,
      idempotencyKey: key(),
    })
    run.sale(hasil.sale.id)
    const isi = await bacaSale(hasil.sale.id)
    assert.equal(isi.sale.promo_diskon, 20_000, 'nominal dibatasi dasar')
    assert.equal(isi.sale.total, 0)
    assert.equal(isi.kas.length, 0, 'total nol tidak menulis kas')
  })
})

dbTest('promo rules reject non-member, below-minimum, inactive, expired and unknown promos', async () => {
  const nama = 'promo rules reject non-member, below-minimum, inactive, expired and unknown promos'
  await withCleanup(nama, async (run) => {
    const today = businessDate()
    const p = await buatProduk(run, { hargaJual: 20_000, stok: 10 })
    const member = await buatPelanggan(run, { nama: 'Bu Uji Promo' })
    const memberOnly = await buatPromo(run, { tipe: 'nominal', nilai: 5_000, khususMember: true })
    const minHigh = await buatPromo(run, { tipe: 'nominal', nilai: 5_000, minimalBelanja: 50_000 })
    const inactive = await buatPromo(run, { aktif: false })
    const expired = await buatPromo(run, {
      mulai: addDays(today, -2),
      selesai: addDays(today, -1),
    })

    const dasar = {
      lines: [{ produkId: p, qty: 1 }],
      diskonTipe: 'nominal' as const,
      diskonInput: 0,
      metode: 'tunai' as const,
      dibayar: 50_000,
      idempotencyKey: key(),
    }

    await assert.rejects(() => jual({ ...dasar, promoId: memberOnly.id }), tolak('PROMO_TIDAK_BERLAKU'))
    await assert.rejects(() => jual({ ...dasar, promoId: minHigh.id }), tolak('PROMO_TIDAK_BERLAKU'))
    await assert.rejects(() => jual({ ...dasar, promoId: inactive.id }), tolak('PROMO_TIDAK_BERLAKU'))
    await assert.rejects(() => jual({ ...dasar, promoId: expired.id }), tolak('PROMO_TIDAK_BERLAKU'))
    await assert.rejects(() => jual({ ...dasar, promoId: randomUUID() }), tolak('PROMO_TIDAK_BERLAKU'))

    const stok = await stokProduk([p])
    assert.equal(stok[p].stok, 10, 'promo ditolak tidak mengubah stok')

    const ok = await jual({
      ...dasar,
      pelangganId: member,
      promoId: memberOnly.id,
      idempotencyKey: key(),
    })
    run.sale(ok.sale.id)
    const isi = await bacaSale(ok.sale.id)
    assert.equal(isi.sale.pelanggan_id, member)
    assert.equal(isi.sale.promo_diskon, 5_000)
    assert.equal(isi.sale.total, 15_000)
  })
})

dbTest('promo discount and PPN match computeSaleTotals', async () => {
  const nama = 'promo discount and PPN match computeSaleTotals'
  await withCleanup(nama, async (run) => {
    const { computeSaleTotals } = await lib<Checkout>('sales-checkout')
    const p = await buatProduk(run, { hargaJual: 10_000, stok: 10 })
    const promo = await buatPromo(run, { tipe: 'persen', nilai: 15 })
    await withPengaturan({ ppn_aktif: true, ppn_persen: 11 }, async () => {
      const hasil = await jual({
        lines: [{ produkId: p, qty: 2 }],
        diskonTipe: 'nominal',
        diskonInput: 500,
        promoId: promo.id,
        metode: 'qris',
        dibayar: 0,
        idempotencyKey: key(),
      })
      run.sale(hasil.sale.id)
      const isi = await bacaSale(hasil.sale.id)
      const promoDiskon = Math.round(((20_000 - 500) * 15) / 100)
      const hitung = computeSaleTotals({
        subtotal: 20_000,
        diskonTipe: 'nominal',
        diskonInput: 500,
        promoDiskon,
        ppnAktif: true,
        ppnPersen: 11,
      })
      assert.equal(isi.sale.promo_diskon, promoDiskon)
      assert.equal(isi.sale.ppn_nominal, hitung.ppnNominal)
      assert.equal(isi.sale.total, hitung.total)
      assert.equal(isi.sale.ppn_nominal, 1_823)
      assert.equal(isi.sale.total, 18_398)
    })
  })
})
