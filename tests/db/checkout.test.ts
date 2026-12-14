// Register: one batch posts the sale, its lines, its ledger rows, its cash and
// (for kasbon) its debt. Every assertion is on rows the test created, never on
// a global count of the shared dev branch.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { lib } from '../helpers/ts.ts'
import {
  baca,
  bacaSale,
  buatPelanggan,
  buatProduk,
  db,
  dbTest,
  denganKunci,
  stokProduk,
  withCleanup,
  withPengaturan,
} from '../helpers/db.ts'

type Checkout = typeof import('../../src/lib/sales-checkout.ts')

const key = () => randomUUID()

/** Post under the settings lock: withPengaturan flips shop-wide flags. */
const jualTerkunci = async (input: any) => {
  const { createSale } = await lib<Checkout>('sales-checkout')
  return denganKunci(() => createSale(input))
}
const tolak = (code: string) => (e: { code?: string }) => {
  assert.equal(e.code, code)
  return true
}

dbTest('checkout posts one sale, one line per item, and one keluar per line', async () => {
  const nama = 'checkout posts one sale, one line per item, and one keluar per line'
  await withCleanup(nama, async (run) => {
    const [p1, p2] = [
      await buatProduk(run, { hargaJual: 10_000, hargaModal: 6_000, stok: 10 }),
      await buatProduk(run, { hargaJual: 25_000, hargaModal: 15_000, stok: 10 }),
    ]

    const hasil = await jualTerkunci({
      lines: [
        { produkId: p1, qty: 2 },
        { produkId: p2, qty: 3 },
      ],
      diskonTipe: 'nominal',
      diskonInput: 0,
      metode: 'tunai',
      dibayar: 100_000,
      idempotencyKey: key(),
    })
    run.sale(hasil.sale.id)

    const isi = await bacaSale(hasil.sale.id)
    assert.equal(isi.sale.jumlah_item, 5, 'jumlah_item = Σ qty')
    assert.equal(isi.sale.subtotal, 95_000, 'subtotal dari harga produk, bukan dari klien')
    assert.equal(isi.sale.total, 95_000)
    assert.match(isi.sale.no_struk, /^TP-\d{8}-\d{4}$/, 'no_struk TP-YYYYMMDD-NNNN')

    assert.equal(isi.lines.length, 2, 'satu baris per item')
    const l1 = isi.lines.find((l: any) => l.produk_id === p1)
    const l2 = isi.lines.find((l: any) => l.produk_id === p2)
    assert.equal(l1.qty, 2)
    assert.equal(l1.subtotal, 20_000)
    assert.equal(l1.harga_modal, 6_000, 'HPP dibekukan di baris')
    assert.equal(l2.qty, 3)
    assert.equal(l2.subtotal, 75_000)
    assert.equal(l2.harga_modal, 15_000)

    const keluar = isi.movements.filter((m: any) => m.jenis === 'keluar')
    assert.equal(keluar.length, 2, 'satu keluar per baris')
    assert.deepEqual(
      keluar.map((m: any) => m.qty_delta).sort((a: number, b: number) => a - b),
      [-3, -2],
    )

    const stok = await stokProduk([p1, p2])
    assert.equal(stok[p1].stok, 8, 'cache stok berkurang sebesar qty terjual')
    assert.equal(stok[p2].stok, 7)
    assert.equal(stok[p1].stok, stok[p1].ledger)
    assert.equal(stok[p2].stok, stok[p2].ledger)
  })
})

dbTest('a tunai sale posts one kas masuk equal to the total kept, not the tender', async () => {
  const nama = 'a tunai sale posts one kas masuk equal to the total kept, not the tender'
  await withCleanup(nama, async (run) => {
    const p = await buatProduk(run, { hargaJual: 40_000, stok: 10 })
    const hasil = await jualTerkunci({
      lines: [{ produkId: p, qty: 2 }],
      diskonTipe: 'nominal',
      diskonInput: 0,
      metode: 'tunai',
      dibayar: 100_000,
      idempotencyKey: key(),
    })
    run.sale(hasil.sale.id)

    const isi = await bacaSale(hasil.sale.id)
    assert.equal(isi.sale.total, 80_000)
    assert.equal(isi.sale.kembalian, 20_000)
    assert.equal(isi.kas.length, 1, 'satu baris kas untuk satu penjualan tunai')
    assert.equal(isi.kas[0].arah, 'masuk')
    assert.equal(isi.kas[0].kategori, 'penjualan')
    assert.equal(isi.kas[0].nominal, 80_000, 'laci menerima total, bukan uang yang diserahkan')
  })
})

dbTest('a qris sale posts no kas entry because no cash moved', async () => {
  const nama = 'a qris sale posts no kas entry because no cash moved'
  await withCleanup(nama, async (run) => {
    const p = await buatProduk(run, { hargaJual: 30_000, stok: 10 })
    const hasil = await jualTerkunci({
      lines: [{ produkId: p, qty: 1 }],
      diskonTipe: 'nominal',
      diskonInput: 0,
      metode: 'qris',
      dibayar: 0,
      idempotencyKey: key(),
    })
    run.sale(hasil.sale.id)

    const isi = await bacaSale(hasil.sale.id)
    assert.equal(isi.sale.total, 30_000)
    assert.equal(isi.sale.dibayar, 30_000, 'qris dicatat lunas tanpa uang tunai')
    assert.equal(isi.kas.length, 0, 'qris tidak menyentuh buku kas')
  })
})

dbTest('a kasbon sale posts only the DP and opens the rest as a debt', async () => {
  const nama = 'a kasbon sale posts only the DP and opens the rest as a debt'
  await withCleanup(nama, async (run) => {
    const p = await buatProduk(run, { hargaJual: 40_000, stok: 10 })
    const pelanggan = await buatPelanggan(run, { nama: 'Bu Uji Kasbon' })
    const hasil = await jualTerkunci({
      lines: [{ produkId: p, qty: 1 }],
      diskonTipe: 'nominal',
      diskonInput: 0,
      metode: 'kasbon',
      dibayar: 15_000,
      pelangganId: pelanggan,
      idempotencyKey: key(),
    })
    run.sale(hasil.sale.id)

    const isi = await bacaSale(hasil.sale.id)
    assert.equal(isi.sale.total, 40_000)
    assert.equal(isi.kas.length, 1)
    assert.equal(isi.kas[0].nominal, 15_000, 'hanya DP yang masuk laci')
    assert.equal(isi.kasbons.length, 1, 'satu kasbon per penjualan kasbon')
    assert.equal(isi.kasbons[0].nominal_awal, 40_000)
    assert.equal(isi.kasbons[0].sisa, 25_000, 'sisa = total − dibayar')
    assert.equal(isi.kasbons[0].status, 'aktif')
    assert.equal(isi.kasbons[0].pelanggan_id, pelanggan)
    run.kasbon(isi.kasbons[0].id)
  })
})

dbTest('a kasbon DP above the total is rejected, never clamped', async () => {
  const nama = 'a kasbon DP above the total is rejected, never clamped'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const p = await buatProduk(run, { hargaJual: 40_000, stok: 10 })
    const pelanggan = await buatPelanggan(run)
    const k = key()

    await assert.rejects(
      jualTerkunci({
        lines: [{ produkId: p, qty: 1 }],
        diskonTipe: 'nominal',
        diskonInput: 0,
        metode: 'kasbon',
        dibayar: 50_000,
        pelangganId: pelanggan,
        idempotencyKey: k,
      }),
      tolak('BAYAR_KURANG'),
      'DP melebihi total ditolak, bukan dipotong ke total',
    )

    const [[sisa]] = await baca([
      sql`select (select count(*)::int from sales where idempotency_key = ${k}) as sale,
                 (select count(*)::int from stock_movements where produk_id = ${p} and jenis <> 'masuk') as mov,
                 (select stok from products where id = ${p}) as stok`,
    ])
    assert.equal(sisa.sale, 0, 'tidak ada penjualan tersimpan')
    assert.equal(sisa.mov, 0, 'stok tidak bergerak')
    assert.equal(sisa.stok, 10)
  })
})

dbTest('a duplicate produk_id in one cart is rejected and posts nothing', async () => {
  const nama = 'a duplicate produk_id in one cart is rejected and posts nothing'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const p = await buatProduk(run, { stok: 10 })
    const k = key()

    await assert.rejects(
      jualTerkunci({
        lines: [
          { produkId: p, qty: 1 },
          { produkId: p, qty: 2 },
        ],
        diskonTipe: 'nominal',
        diskonInput: 0,
        metode: 'tunai',
        dibayar: 100_000,
        idempotencyKey: k,
      }),
      tolak('VALIDASI'),
      'duplikat produk ditolak, tidak digabung',
    )

    const [[sisa]] = await baca([
      sql`select (select count(*)::int from sales where idempotency_key = ${k}) as sale,
                 (select stok from products where id = ${p}) as stok`,
    ])
    assert.equal(sisa.sale, 0)
    assert.equal(sisa.stok, 10)
  })
})

dbTest('a repeated idempotency key returns the first sale and posts it once', async () => {
  const nama = 'a repeated idempotency key returns the first sale and posts it once'
  await withCleanup(nama, async (run) => {
    const p = await buatProduk(run, { hargaJual: 10_000, stok: 10 })
    const k = key()
    const input = {
      lines: [{ produkId: p, qty: 2 }],
      diskonTipe: 'nominal' as const,
      diskonInput: 0,
      metode: 'tunai' as const,
      dibayar: 20_000,
      idempotencyKey: k,
    }

    const pertama = await jualTerkunci(input)
    run.sale(pertama.sale.id)
    const kedua = await jualTerkunci(input)

    assert.equal(kedua.sale.id, pertama.sale.id, 'kunci yang sama mengembalikan penjualan yang sama')
    assert.equal(kedua.lines.length, pertama.lines.length)
    const isi = await bacaSale(pertama.sale.id)
    assert.equal(isi.movements.length, 1, 'stok hanya berkurang sekali')
    assert.equal(isi.kas.length, 1, 'kas hanya bertambah sekali')
    const stok = await stokProduk([p])
    assert.equal(stok[p].stok, 8)
  })
})

dbTest('a discount above the subtotal is rejected and posts nothing', async () => {
  const nama = 'a discount above the subtotal is rejected and posts nothing'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const p = await buatProduk(run, { hargaJual: 1_000, stok: 10 })
    const k = key()

    await assert.rejects(
      jualTerkunci({
        lines: [{ produkId: p, qty: 1 }],
        diskonTipe: 'nominal',
        diskonInput: 2_000,
        metode: 'tunai',
        dibayar: 0,
        idempotencyKey: k,
      }),
      (e: { code?: string }) => {
        // `sales_diskon_check` (and the non-negative total it implies) is the guard.
        assert.ok(
          ['DISKON_TERLALU_BESAR', 'VALIDASI'].includes(String(e.code)),
          `ditolak oleh constraint diskon, bukan dijepit (kode: ${e.code})`,
        )
        return true
      },
    )

    const [[sisa]] = await baca([
      sql`select (select count(*)::int from sales where idempotency_key = ${k}) as sale,
                 (select stok from products where id = ${p}) as stok`,
    ])
    assert.equal(sisa.sale, 0)
    assert.equal(sisa.stok, 10)
  })
})

dbTest('tunai tendered below the total is rejected and posts nothing', async () => {
  const nama = 'tunai tendered below the total is rejected and posts nothing'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const p = await buatProduk(run, { hargaJual: 25_000, stok: 10 })
    const k = key()

    await assert.rejects(
      jualTerkunci({
        lines: [{ produkId: p, qty: 2 }],
        diskonTipe: 'nominal',
        diskonInput: 0,
        metode: 'tunai',
        dibayar: 40_000,
        idempotencyKey: k,
      }),
      tolak('BAYAR_KURANG'),
    )

    const [[sisa]] = await baca([
      sql`select (select count(*)::int from sales where idempotency_key = ${k}) as sale,
                 (select stok from products where id = ${p}) as stok`,
    ])
    assert.equal(sisa.sale, 0)
    assert.equal(sisa.stok, 10)
  })
})

dbTest('a kasbon without a pelanggan is rejected and posts nothing', async () => {
  const nama = 'a kasbon without a pelanggan is rejected and posts nothing'
  await withCleanup(nama, async (run) => {
    const { sql } = await db()
    const p = await buatProduk(run, { hargaJual: 40_000, stok: 10 })
    const k = key()

    await assert.rejects(
      jualTerkunci({
        lines: [{ produkId: p, qty: 1 }],
        diskonTipe: 'nominal',
        diskonInput: 0,
        metode: 'kasbon',
        dibayar: 0,
        pelangganId: null,
        idempotencyKey: k,
      }),
      tolak('VALIDASI'),
    )

    const [[sisa]] = await baca([
      sql`select (select count(*)::int from sales where idempotency_key = ${k}) as sale,
                 (select stok from products where id = ${p}) as stok`,
    ])
    assert.equal(sisa.sale, 0)
    assert.equal(sisa.stok, 10)
  })
})

dbTest('computeSaleTotals equals the totals SQL stored for the same cart', async () => {
  const nama = 'computeSaleTotals equals the totals SQL stored for the same cart'
  await withPengaturan({ ppn_aktif: true, ppn_persen: 11 }, async () => {
    await withCleanup(nama, async (run) => {
      const { computeSaleTotals } = await lib<Checkout>('sales-checkout')
      const [p1, p2] = [
        await buatProduk(run, { hargaJual: 33_333, stok: 10 }),
        await buatProduk(run, { hargaJual: 7_500, stok: 10 }),
      ]
      const subtotal = 33_333 * 2 + 7_500 * 1
      const diskonInput = 15
      const pratinjau = computeSaleTotals({
        subtotal,
        diskonTipe: 'persen',
        diskonInput,
        ppnAktif: true,
        ppnPersen: 11,
      })

      const hasil = await jualTerkunci({
        lines: [
          { produkId: p1, qty: 2 },
          { produkId: p2, qty: 1 },
        ],
        diskonTipe: 'persen',
        diskonInput,
        metode: 'qris',
        dibayar: 0,
        idempotencyKey: key(),
      })
      run.sale(hasil.sale.id)

      const tersimpan = (await bacaSale(hasil.sale.id)).sale
      assert.equal(tersimpan.subtotal, pratinjau.subtotal)
      assert.equal(tersimpan.diskon, pratinjau.diskon, 'persen → rupiah dikonversi sekali')
      assert.equal(tersimpan.ppn_nominal, pratinjau.ppnNominal, 'PPN atas subtotal − diskon')
      assert.equal(tersimpan.total, pratinjau.total)
    })
  })
})

dbTest('negative stock is blocked by default and allowed when the toggle is on', async () => {
  const nama = 'negative stock is blocked by default and allowed when the toggle is on'
  await withPengaturan({ izinkan_stok_minus: false }, async () => {
    await withCleanup(nama, async (run) => {
      const p = await buatProduk(run, { hargaJual: 10_000, stok: 1 })
      const jual = (dibayar: number) =>
        jualTerkunci({
          lines: [{ produkId: p, qty: 2 }],
          diskonTipe: 'nominal',
          diskonInput: 0,
          metode: 'tunai',
          dibayar,
          idempotencyKey: key(),
        })

      await assert.rejects(
        jual(20_000),
        tolak('STOK_KURANG'),
        'stok kurang diblokir saat izinkan_stok_minus = false',
      )
      assert.equal((await stokProduk([p]))[p].stok, 1)

      await withPengaturan({ izinkan_stok_minus: true }, async () => {
        const hasil = await jual(20_000)
        run.sale(hasil.sale.id)
        const isi = await bacaSale(hasil.sale.id)
        assert.equal(isi.movements.length, 1, 'pergerakan tetap tercatat walau stok minus')
        assert.equal(isi.movements[0].qty_delta, -2)
        const stok = await stokProduk([p])
        assert.equal(stok[p].stok, -1, 'stok boleh minus saat toggle aktif')
        assert.equal(stok[p].stok, stok[p].ledger)
      })
    })
  })
})




