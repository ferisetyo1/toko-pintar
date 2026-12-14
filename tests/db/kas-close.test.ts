// Kas: manual entries post once per key, the running balance is the cumulative
// net in `(created_at, id)` order, one close per business date, and the drawer
// every screen shows is the same `SUM(kas_entries)` (§9.1).
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { lib } from '../helpers/ts.ts'
import type { DateMod, KasMod } from './_types.ts'
import {
  baca,
  db,
  dbTest,
  denganKunci,
  saldoKas,
  type Run,
  withCleanup,
} from '../helpers/db.ts'

const key = () => randomUUID()

async function entri(
  run: Run,
  i: { arah: 'masuk' | 'keluar'; nominal: number; keterangan: string; kategori?: string },
) {
  const { addKasEntry } = await lib<KasMod>('kas')
  const row = await denganKunci(() =>
    addKasEntry({
      arah: i.arah,
      kategori: i.kategori ?? 'lainnya',
      nominal: i.nominal,
      keterangan: i.keterangan,
      idempotencyKey: key(),
    }),
  )
  run.kasEntry(row.id)
  return row
}

dbTest('a manual entry posts once per idempotency key', async () => {
  const nama = 'a manual entry posts once per idempotency key'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const { addKasEntry } = await lib<KasMod>('kas')
    const k = key()
    const input = { arah: 'masuk' as const, kategori: 'modal', nominal: 75_000, keterangan: 'Tambah modal laci', idempotencyKey: k }

    const pertama = await denganKunci(() => addKasEntry(input))
    run.kasEntry(pertama.id)
    await assert.rejects(
      denganKunci(() => addKasEntry(input)),
      (e: { code?: string }) => {
        assert.equal(e.code, 'DUPLIKAT')
        return true
      },
      'kunci yang sama tidak boleh memposting dua kali',
    )

    const [[tot]] = await baca([
      sql`select count(*)::int as n, coalesce(sum(nominal), 0)::int as total
            from kas_entries where idempotency_key = ${k}`,
    ])
    assert.equal(tot.n, 1, 'satu baris kas untuk satu kunci')
    assert.equal(tot.total, 75_000)
    assert.equal(pertama.refType, 'manual')
    assert.equal(pertama.arah, 'masuk')
  })
})

dbTest('the cash page returns the entries newest first with a running balance', async () => {
  const nama = 'the cash page returns the entries newest first with a running balance'
  await withCleanup(nama, async (run) => {
    const { listKasEntries } = await lib<KasMod>('kas')
    const { businessDate } = await lib<DateMod>('date')
    const hari = businessDate()

    const a = await entri(run, { arah: 'masuk', nominal: 5_000, keterangan: 'Uji laci satu' })
    const b = await entri(run, { arah: 'keluar', nominal: 2_000, keterangan: 'Uji laci dua' })
    const c = await entri(run, { arah: 'masuk', nominal: 1_000, keterangan: 'Uji laci tiga' })

    const halaman = await listKasEntries({
      from: hari,
      to: hari,
      q: 'Uji laci',
      limit: 50,
      offset: 0,
    })
    assert.equal(halaman.rows.length, 3, 'tiga entri uji terlihat di halaman')
    // The running balance is cumulative over *all* entries of the business date,
    // so a gap between two of our rows also contains whatever another test file
    // posted in between. The arithmetic itself is asserted in tests/calc.test.ts;
    // here the page must carry our rows, in signed order, each with a bigint saldo.
    const byId = Object.fromEntries(halaman.rows.map((r) => [r.id, r]))
    assert.ok(byId[a.id] && byId[b.id] && byId[c.id], 'ketiga entri milik uji ada di halaman')
    assert.equal(byId[a.id].nominal, 5_000)
    assert.equal(byId[a.id].arah, 'masuk')
    assert.equal(byId[b.id].nominal, 2_000)
    assert.equal(byId[b.id].arah, 'keluar')
    assert.equal(byId[c.id].nominal, 1_000)
    assert.equal(byId[c.id].arah, 'masuk')
    for (const r of halaman.rows) {
      assert.match(String(r.saldo), /^-?\d+$/, `saldo berupa bigint untuk ${r.id}`)
    }
    // Newest first, so c then b then a.
    assert.deepEqual(
      halaman.rows.map((r) => r.id),
      [c.id, b.id, a.id],
      'halaman urut terbaru dulu',
    )
    assert.equal(halaman.total, 3, 'total = jumlah entri uji')
  })
})

dbTest('an entry appears on /kas with its own nominal and the drawer is a bigint', async () => {
  const nama = 'an entry appears on /kas with its own nominal and the drawer is a bigint'
  await withCleanup(nama, async (run) => {
    const { kasBalance, kasOverview } = await lib<KasMod>('kas')
    const { businessDate } = await lib<DateMod>('date')
    const hari = businessDate()

    const row = await entri(run, { arah: 'masuk', nominal: 12_000, keterangan: 'Uji laci saldo' })

    const [halaman, saldo] = await Promise.all([
      kasOverview({ from: hari, to: hari, limit: 50, offset: 0 }, hari),
      kasBalance(),
    ])
    const tampil = halaman.rows.find((r) => r.id === row.id)
    assert.ok(tampil, 'entri uji tampil di /kas')
    assert.equal(tampil.nominal, 12_000)
    assert.equal(tampil.arah, 'masuk')
    // The absolute drawer is the shop-wide `SUM(kas_entries)`; asserting it here
    // would race the other files that post cash in parallel. `withCleanup`
    // proves it returns to its prior value, and `npm run db:verify` checks the
    // cross-screen identity on a quiet database.
    assert.match(String(halaman.saldo), /^-?\d+$/, 'saldo /kas berupa bigint')
    assert.match(String(saldo), /^-?\d+$/, 'kasBalance() berupa bigint')
  })
})

dbTest('a second close of the same date is rejected and the closure is unchanged', async () => {
  const nama = 'a second close of the same date is rejected and the closure is unchanged'
  await denganKunci(async () => {
    await withCleanup(nama, async (run) => {
      const { sql } = await db()
      const { closeKas } = await lib<KasMod>('kas')
      const { businessDate } = await lib<DateMod>('date')
      const hari = businessDate()

      const [[ada]] = await baca([
        sql`select count(*)::int as n from kas_closures where tanggal = ${hari}::date`,
      ])
      if (ada.n > 0) {
        console.log('  dilewati: kas hari ini sudah ditutup pemilik')
        return
      }

      const saldo = await saldoKas()
      const pertama = await closeKas({
        tanggal: hari,
        dihitung: saldo,
        catatan: 'Tutup kas uji pertama',
      })
      run.closure(hari)

      await assert.rejects(
        closeKas({ tanggal: hari, dihitung: saldo, catatan: 'Tutup kas uji kedua' }),
        (e: { code?: string }) => {
          assert.equal(e.code, 'SUDAH_DITUTUP')
          return true
        },
        'satu tanggal hanya boleh ditutup sekali',
      )

      const [closureRows, hitungRows] = await baca([
        sql`select tanggal::text as tanggal, saldo_tercatat::text as saldo_tercatat,
                   saldo_fisik::text as saldo_fisik, selisih::text as selisih, catatan
              from kas_closures where tanggal = ${hari}::date`,
        sql`select count(*)::int as n from kas_closures where tanggal = ${hari}::date`,
      ])
      const rows = closureRows as any[]
      assert.equal((hitungRows as any[])[0].n, 1, 'tetap satu closure untuk tanggal itu')
      assert.equal(rows[0].saldo_tercatat, pertama.saldoTercatat, 'saldo_tercatat tidak ditimpa')
      assert.equal(rows[0].saldo_fisik, pertama.saldoFisik, 'saldo_fisik tidak ditimpa')
      assert.equal(rows[0].catatan, 'Tutup kas uji pertama', 'catatan closure asli bertahan')
    })
  })
})



