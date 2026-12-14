// Kasbon: a manual debt moves no cash, a payment posts exactly one kas masuk and
// one payment row, an overpayment is rejected rather than clamped, a replay is
// refused, and a write-off changes status only (§9.1).
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { lib } from '../helpers/ts.ts'
import type { KasbonMod } from './_types.ts'
import {
  baca,
  buatPelanggan,
  db,
  dbTest,
  denganKunci,
  withCleanup,
} from '../helpers/db.ts'

const key = () => randomUUID()
const tolak = (code: string) => (e: { code?: string }) => {
  assert.equal(e.code, code)
  return true
}

dbTest('a manual kasbon moves no cash and opens the full amount as debt', async () => {
  const nama = 'a manual kasbon moves no cash and opens the full amount as debt'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const { createKasbon } = await lib<KasbonMod>('kasbon')
    const pelanggan = await buatPelanggan(run, { nama: 'Pak Uji Utang' })

    const kasbon = await createKasbon({
      pelangganId: pelanggan,
      nominal: 120_000,
      keterangan: 'Utang sembako mingguan',
      jatuhTempo: '2030-01-01',
    })
    run.kasbon(kasbon.id)

    assert.equal(kasbon.saleId, null, 'kasbon manual tidak terkait penjualan')
    assert.equal(kasbon.sisa, 120_000, 'sisa awal = nominal')
    assert.equal(kasbon.status, 'aktif')

    const [barisRows, kasRows] = await baca([
      sql`select k.id, k.nominal_awal, k.sisa, k.status, k.pelanggan_id
            from kasbons k where k.id = ${kasbon.id}`,
      sql`select count(*)::int as n from kas_entries where ref_id = ${kasbon.id}`,
    ])
    const baris = (barisRows as any[])[0]
    const kas = (kasRows as any[])[0]
    assert.equal(baris.nominal_awal, 120_000)
    assert.equal(baris.sisa, 120_000)
    assert.equal(baris.pelanggan_id, pelanggan)
    assert.equal(kas.n, 0, 'kasbon manual tidak menyentuh buku kas')
  })
})

dbTest('a payment posts one kas masuk, one payment row, and lowers the sisa', async () => {
  const nama = 'a payment posts one kas masuk, one payment row, and lowers the sisa'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const { createKasbon, payKasbon } = await lib<KasbonMod>('kasbon')
    const pelanggan = await buatPelanggan(run)
    const kasbon = await createKasbon({ pelangganId: pelanggan, nominal: 100_000 })
    run.kasbon(kasbon.id)

    const hasil = await denganKunci(() =>
      payKasbon({ id: kasbon.id, nominal: 40_000, keterangan: 'Cicil pertama', idempotencyKey: key() }),
    )

    assert.equal(hasil.kasbon.sisa, 60_000, 'sisa = 100.000 − 40.000')
    assert.equal(hasil.kasbon.status, 'aktif')
    assert.equal(hasil.payment.nominal, 40_000)
    assert.equal(hasil.payment.kasKategori, 'kasbon_pelunasan')

    const [payRows, kasRows, headRows] = await baca([
      sql`select nominal, kas_entry_id, tanggal::text as tanggal
            from kasbon_payments where kasbon_id = ${kasbon.id}`,
      sql`select arah, kategori, nominal from kas_entries where ref_id = ${kasbon.id}`,
      sql`select sisa, status from kasbons where id = ${kasbon.id}`,
    ])
    assert.equal((payRows as any[]).length, 1, 'satu baris pembayaran')
    assert.equal((payRows as any[])[0].nominal, 40_000)
    assert.equal((kasRows as any[]).length, 1, 'satu kas masuk per pembayaran')
    assert.equal((kasRows as any[])[0].arah, 'masuk')
    assert.equal((kasRows as any[])[0].kategori, 'kasbon_pelunasan')
    assert.equal((kasRows as any[])[0].nominal, 40_000, 'laci menerima tepat nominal cicilan')
    assert.equal((payRows as any[])[0].kas_entry_id !== null, true, 'pembayaran menunjuk baris kasnya')
    assert.equal((headRows as any[])[0].sisa, 60_000)
  })
})

dbTest('a payment that clears the debt flips it to lunas', async () => {
  const nama = 'a payment that clears the debt flips it to lunas'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const { createKasbon, payKasbon } = await lib<KasbonMod>('kasbon')
    const pelanggan = await buatPelanggan(run)
    const kasbon = await createKasbon({ pelangganId: pelanggan, nominal: 55_000 })
    run.kasbon(kasbon.id)

    const hasil = await denganKunci(() =>
      payKasbon({ id: kasbon.id, nominal: 55_000, idempotencyKey: key() }),
    )
    assert.equal(hasil.kasbon.sisa, 0)
    assert.equal(hasil.kasbon.status, 'lunas')

    const [headRows, kasRows] = await baca([
      sql`select sisa, status from kasbons where id = ${kasbon.id}`,
      sql`select count(*)::int as n from kas_entries where ref_id = ${kasbon.id}`,
    ])
    const head = (headRows as any[])[0]
    const kas = (kasRows as any[])[0]
    assert.equal(head.sisa, 0)
    assert.equal(head.status, 'lunas')
    assert.equal(kas.n, 1)
  })
})

dbTest('a payment above the sisa is rejected and posts nothing', async () => {
  const nama = 'a payment above the sisa is rejected and posts nothing'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const { createKasbon, payKasbon } = await lib<KasbonMod>('kasbon')
    const pelanggan = await buatPelanggan(run)
    const kasbon = await createKasbon({ pelangganId: pelanggan, nominal: 30_000 })
    run.kasbon(kasbon.id)
    const k = key()

    await assert.rejects(
      denganKunci(() => payKasbon({ id: kasbon.id, nominal: 50_000, idempotencyKey: k })),
      tolak('SISA_KURANG'),
      'kelebihan bayar ditolak, bukan dipotong ke sisa',
    )

    const [bayarRows, kasRows, headRows] = await baca([
      sql`select count(*)::int as n from kasbon_payments where kasbon_id = ${kasbon.id}`,
      sql`select count(*)::int as n from kas_entries where ref_id = ${kasbon.id}`,
      sql`select sisa, status from kasbons where id = ${kasbon.id}`,
    ])
    const bayar = (bayarRows as any[])[0]
    const kas = (kasRows as any[])[0]
    const head = (headRows as any[])[0]
    assert.equal(bayar.n, 0, 'tidak ada pembayaran tersimpan')
    assert.equal(kas.n, 0, 'tidak ada kas masuk')
    assert.equal(head.sisa, 30_000, 'sisa tidak berubah')
  })
})

dbTest('replaying a payment key is refused and posts one kas masuk', async () => {
  const nama = 'replaying a payment key is refused and posts one kas masuk'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const { createKasbon, payKasbon, findPayment } = await lib<KasbonMod>('kasbon')
    const pelanggan = await buatPelanggan(run)
    const kasbon = await createKasbon({ pelangganId: pelanggan, nominal: 50_000 })
    run.kasbon(kasbon.id)
    const k = key()
    const input = { id: kasbon.id, nominal: 20_000, idempotencyKey: k }

    const pertama = await denganKunci(() => payKasbon(input))
    await assert.rejects(denganKunci(() => payKasbon(input)), (e: { code?: string }) => {
      assert.ok(['DUPLIKAT', 'SISA_KURANG'].includes(String(e.code)), `replay ditolak (kode: ${e.code})`)
      return true
    })

    const replay = await findPayment(k)
    assert.ok(replay, 'findPayment mengembalikan pembayaran yang sudah ada')
    assert.equal(replay.payment.id, pertama.payment.id)

    const [kasRows, bayarRows, headRows] = await baca([
      sql`select count(*)::int as n, coalesce(sum(nominal), 0)::int as total
            from kas_entries where ref_id = ${kasbon.id}`,
      sql`select count(*)::int as n from kasbon_payments where kasbon_id = ${kasbon.id}`,
      sql`select sisa from kasbons where id = ${kasbon.id}`,
    ])
    const kas = (kasRows as any[])[0]
    const bayar = (bayarRows as any[])[0]
    const head = (headRows as any[])[0]
    assert.equal(kas.n, 1, 'kas masuk hanya sekali')
    assert.equal(kas.total, 20_000)
    assert.equal(bayar.n, 1, 'baris pembayaran hanya sekali')
    assert.equal(head.sisa, 30_000, 'sisa tidak berkurang dua kali')
  })
})

dbTest('a write-off changes status only and leaves the cash book alone', async () => {
  const nama = 'a write-off changes status only and leaves the cash book alone'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const { createKasbon, writeOffKasbon } = await lib<KasbonMod>('kasbon')
    const pelanggan = await buatPelanggan(run)
    const kasbon = await createKasbon({
      pelangganId: pelanggan,
      nominal: 80_000,
      keterangan: 'Utang lama',
    })
    run.kasbon(kasbon.id)

    const hasil = await writeOffKasbon({ id: kasbon.id, alasan: 'Pelanggan pindah kota' })
    assert.equal(hasil.status, 'dihapuskan')
    assert.equal(hasil.sisa, 80_000, 'sisa tidak dinolkan: status yang berubah')
    assert.match(hasil.keterangan, /Pelanggan pindah kota/, 'alasan dicatat di keterangan')

    const [headRows, kasRows] = await baca([
      sql`select status, sisa from kasbons where id = ${kasbon.id}`,
      sql`select count(*)::int as n from kas_entries where ref_id = ${kasbon.id}`,
    ])
    const head = (headRows as any[])[0]
    const kas = (kasRows as any[])[0]
    assert.equal(head.status, 'dihapuskan')
    assert.equal(head.sisa, 80_000)
    assert.equal(kas.n, 0, 'hapus buku tidak memposting kas')
  })
})


