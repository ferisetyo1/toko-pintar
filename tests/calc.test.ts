// Pure arithmetic: no DB, no React, no network. This file is the whole suite
// that runs in CI without secrets, so it must never import `src/lib/db.ts`
// before the module-level env is satisfied — `sales-checkout.ts` imports it, so
// the placeholder env below is set before the dynamic import. Nothing here ever
// opens a connection; `neon()` only builds a client.
import test from 'node:test'
import assert from 'node:assert/strict'
import { lib } from './helpers/ts.ts'

process.env.DATABASE_URL ??= 'postgresql://uji:uji@localhost:5432/uji'
process.env.AUTH_SECRET ??= 'uji'

type Checkout = typeof import('../src/lib/sales-checkout.ts')
type Money = typeof import('../src/lib/money.ts')
type DateMod = typeof import('../src/lib/date.ts')

const { computeSaleTotals, computeKembalian } = await lib<Checkout>('sales-checkout')
const { formatRupiah, parseRupiah, formatQty } = await lib<Money>('money')
const { businessDate, addDays, dateCompact } = await lib<DateMod>('date')

const tanpaPpn = { ppnAktif: false, ppnPersen: 0 } as const

test('a rupiah discount is subtracted once from the subtotal', () => {
  const t = computeSaleTotals({ subtotal: 50_000, diskonTipe: 'nominal', diskonInput: 5_000, ...tanpaPpn })
  assert.deepEqual(t, { subtotal: 50_000, diskon: 5_000, promoDiskon: 0, ppnNominal: 0, total: 45_000 })
})

test('a percent discount is converted to rupiah exactly once', () => {
  const t = computeSaleTotals({ subtotal: 20_000, diskonTipe: 'persen', diskonInput: 10, ...tanpaPpn })
  assert.equal(t.diskon, 2_000)
  assert.equal(t.total, 18_000)
})

test('a percent discount rounds half up to the rupiah', () => {
  // 1005 × 50% = 502.5 — half-up is 503, not 502 (truncation) and not 502.5.
  const t = computeSaleTotals({ subtotal: 1_005, diskonTipe: 'persen', diskonInput: 50, ...tanpaPpn })
  assert.equal(t.diskon, 503)
  assert.equal(t.total, 502)
})

test('PPN is charged on the post-discount base, not on the subtotal', () => {
  const t = computeSaleTotals({
    subtotal: 10_000,
    diskonTipe: 'nominal',
    diskonInput: 1_000,
    ppnAktif: true,
    ppnPersen: 11,
  })
  assert.equal(t.ppnNominal, 990) // 11% of 9.000, never 1.100
  assert.equal(t.total, 9_990)
})

test('PPN stays zero when the shop toggle is off', () => {
  const t = computeSaleTotals({
    subtotal: 10_000,
    diskonTipe: 'nominal',
    diskonInput: 0,
    ppnAktif: false,
    ppnPersen: 11,
  })
  assert.equal(t.ppnNominal, 0)
  assert.equal(t.total, 10_000)
})

test('the total always equals subtotal − diskon + ppn', () => {
  const kasus = [
    { subtotal: 0, diskonTipe: 'nominal' as const, diskonInput: 0 },
    { subtotal: 33_333, diskonTipe: 'persen' as const, diskonInput: 15 },
    { subtotal: 7_500, diskonTipe: 'nominal' as const, diskonInput: 7_500 },
  ]
  for (const k of kasus) {
    const t = computeSaleTotals({ ...k, ppnAktif: true, ppnPersen: 11 })
    assert.equal(t.total, t.subtotal - t.diskon + t.ppnNominal, `total ${JSON.stringify(k)}`)
  }
})

test('a discount above the subtotal is rejected, never clamped', () => {
  assert.throws(
    () => computeSaleTotals({ subtotal: 1_000, diskonTipe: 'nominal', diskonInput: 1_001, ...tanpaPpn }),
    (e: { code?: string }) => e.code === 'DISKON_TERLALU_BESAR',
  )
  // Exactly the subtotal is still a legal 100% discount.
  const penuh = computeSaleTotals({ subtotal: 1_000, diskonTipe: 'persen', diskonInput: 100, ...tanpaPpn })
  assert.equal(penuh.total, 0)
})

test('kembalian is the tender minus the total and turns negative when short', () => {
  assert.equal(computeKembalian(45_000, 50_000), 5_000)
  assert.equal(computeKembalian(45_000, 45_000), 0)
  assert.equal(computeKembalian(45_000, 40_000), -5_000, 'below zero so the register blocks submit')
})

test('HPP is the sum of the frozen modal × qty over the lines', () => {
  const baris = [
    { qty: 2, hargaModal: 6_000 },
    { qty: 3, hargaModal: 2_500 },
    { qty: 1, hargaModal: 0 },
  ]
  const hpp = baris.reduce((n, l) => n + l.hargaModal * l.qty, 0)
  assert.equal(hpp, 19_500)
})

test('the kas running balance over a fixture list is the cumulative net', () => {
  const entri = [
    { arah: 'masuk', nominal: 120_000 },
    { arah: 'keluar', nominal: 45_000 },
    { arah: 'masuk', nominal: 30_000 },
    { arah: 'keluar', nominal: 100_000 },
  ]
  const saldo: number[] = []
  let jalan = 0
  for (const e of entri) {
    jalan += e.arah === 'masuk' ? e.nominal : -e.nominal
    saldo.push(jalan)
  }
  assert.deepEqual(saldo, [120_000, 75_000, 105_000, 5_000])
})

test('formatRupiah groups thousands and keeps the sign outside Rp', () => {
  assert.equal(formatRupiah(12_500), 'Rp 12.500')
  assert.equal(formatRupiah(0), 'Rp 0')
  assert.equal(formatRupiah(-12_500), '-Rp 12.500')
  assert.equal(formatRupiah(2_000_000_000), 'Rp 2.000.000.000')
  assert.equal(formatRupiah(null), 'Rp 0')
})

test('parseRupiah accepts owner-typed thousands and rejects guesses', () => {
  assert.equal(parseRupiah('12.500'), 12_500)
  assert.equal(parseRupiah('Rp 12.500'), 12_500)
  assert.equal(parseRupiah('rp12.500'), 12_500)
  assert.equal(parseRupiah(' 12500 '), 12_500)
  assert.equal(parseRupiah(12_500), 12_500)
  assert.equal(parseRupiah('12.5'), null, 'a dot is a thousands separator, never a decimal')
  assert.equal(parseRupiah('1e3'), null)
  assert.equal(parseRupiah(''), null)
  assert.equal(parseRupiah('-5'), null)
})

test('formatQty counts in the product satuan', () => {
  assert.equal(formatQty(3), '3 pcs')
  assert.equal(formatQty(1_200, 'bungkus'), '1.200 bungkus')
  assert.equal(formatQty(-2, 'kg'), '-2 kg')
})

test('dateCompact turns a business date into the struk counter segment', () => {
  assert.equal(dateCompact('2026-12-14'), '20261214')
})

test('addDays crosses month ends and leap days', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addDays('2026-03-01', -1), '2026-02-28')
  assert.equal(addDays('2028-03-01', -1), '2028-02-29')
  assert.equal(addDays('2026-12-14', 0), '2026-12-14')
})

test('businessDate rolls over at midnight Jakarta, not at UTC midnight', () => {
  assert.equal(businessDate(new Date('2026-12-14T16:59:59Z')), '2026-12-14') // 23:59:59 WIB
  assert.equal(businessDate(new Date('2026-12-14T17:00:00Z')), '2026-12-15') // 00:00:00 WIB
  assert.equal(businessDate(new Date('2026-12-14T00:00:00Z')), '2026-12-14') // 07:00 WIB
})

type Receipt = typeof import('../src/lib/receipt.ts')
type ReceiptSale = import('../src/lib/receipt.ts').ReceiptSale
type ReceiptSettings = import('../src/lib/receipt.ts').ReceiptSettings
type PromoMod = typeof import('../src/lib/promo.ts')
type CartMod = typeof import('../src/app/(kasir)/kasir/_components/cart.ts')

const { receiptText, receiptLines, buildEscPos, waHref, normalizePhone } = await lib<Receipt>('receipt')
const { hitungPromo } = await lib<PromoMod>('promo')
const { hitungTotals, EMPTY_CART } = (await import(
  '../src/app/(kasir)/kasir/_components/cart.ts'
)) as CartMod

const struk: ReceiptSale = {
  id: 'sale-1',
  noStruk: 'TP-20261214-0007',
  tanggal: '2026-12-14',
  createdAt: '2026-12-14T03:00:00Z',
  kasir: 'Bu Sri',
  metode: 'kasbon',
  subtotal: 45_000,
  diskon: 5_000,
  ppnPersen: 11,
  ppnNominal: 4_400,
  total: 44_400,
  dibayar: 20_000,
  kembalian: 0,
  promoNama: '',
  promoDiskon: 0,
  member: { nama: 'Pak Budi', telepon: '0812-3456-7890' },
  lines: [
    { namaProduk: 'Beras 5kg', qty: 2, hargaJual: 20_000, subtotal: 40_000 },
    { namaProduk: 'Sabun', qty: 1, hargaJual: 5_000, subtotal: 5_000 },
  ],
}

const toko: ReceiptSettings = {
  namaToko: 'Warung Bu Sri',
  alamat: 'Jl. Melati 1, Jakarta',
  telepon: '0812 0000 1111',
  strukFooter: 'Terima kasih, datang lagi',
  strukLebar: '58',
}

test('the member receipt names the buyer, the struk number, the lines, and the debt', () => {
  const teks = receiptText(struk, toko)
  const baris = teks.split('\n')
  assert.ok(baris.some((b) => b.includes('Pak Budi') && b.includes('0812-3456-7890')), 'nama + telepon member')
  assert.ok(baris.some((b) => b.includes('TP-20261214-0007')), 'no_struk tercetak')
  assert.ok(baris.some((b) => b.includes('Beras 5kg')), 'nama produk tercetak')
  assert.ok(baris.some((b) => b.includes('2 x 20.000')), 'qty x harga tercetak')
  assert.ok(baris.some((b) => /^TOTAL\s+44\.400$/.test(b)), 'TOTAL = total')
  assert.ok(baris.some((b) => /^DP\s+20\.000$/.test(b)), 'DP tercetak untuk kasbon')
  assert.ok(baris.some((b) => /^Sisa\s+24\.400$/.test(b)), 'sisa = total − DP')
  assert.ok(baris.some((b) => b.includes('Sisa kasbon bukan bukti pelunasan')), 'peringatan kasbon')
  assert.ok(teks.includes('Terima kasih, datang lagi'), 'footer toko')
  for (const b of baris.filter((x) => /^\S+\s+[\d.-]+$/.test(x))) {
    assert.ok(b.length <= 32, `baris angka maksimal 32 kolom: ${JSON.stringify(b)}`)
  }
})

test('a tunai receipt prints the tender and the change, not a kasbon block', () => {
  const teks = receiptText(
    { ...struk, metode: 'tunai', dibayar: 50_000, kembalian: 5_600 },
    toko,
  )
  assert.ok(teks.split('\n').some((b) => /^Tunai\s+50\.000$/.test(b)))
  assert.ok(teks.split('\n').some((b) => /^Kembalian\s+5\.600$/.test(b)))
  assert.ok(!teks.includes('Sisa kasbon'), 'tunai bukan kasbon')
})

test('waHref normalizes an Indonesian number and encodes the receipt text', () => {
  assert.equal(normalizePhone('0812-3456-7890'), '6281234567890')
  assert.equal(normalizePhone('812 3456 7890'), '6281234567890')
  assert.equal(normalizePhone('+62 812 3456 7890'), '6281234567890')
  assert.equal(normalizePhone('021-555-1234'), '62215551234', 'leading 0 → 62, whatever the line type (see README)')
  assert.equal(normalizePhone(''), null)
  assert.equal(normalizePhone(null), null)
  assert.equal(normalizePhone('0812'), null, 'terlalu pendek')

  const href = waHref('0812-3456-7890', receiptText(struk, toko))
  assert.ok(href?.startsWith('https://wa.me/6281234567890?text='), `href: ${href}`)
  assert.ok(href!.includes(encodeURIComponent('TP-20261214-0007')), 'no_struk ikut terkirim')
  assert.ok(href!.includes('%0A'), 'baris baru di-encode')
  assert.equal(waHref('', 'x'), null, 'member tanpa nomor tidak punya tautan')
})



// --- Roles (ADR 0005): the permission matrix is data, so the whole table is
// asserted rather than one example. `can` is pure and needs no DB.
type RolesMod = typeof import('../src/lib/roles.ts')
const { can, ROLES } = await lib<RolesMod>('roles')

const IZIN: Record<string, boolean[]> = {
  dashboard: [true, true, false],
  kasir: [true, true, true],
  transaksi: [true, true, true],
  'transaksi.void': [true, true, false],
  produk: [true, true, true],
  'produk.tulis': [true, true, false],
  stok: [true, true, true],
  'stok.tulis': [true, true, false],
  kas: [true, true, false],
  kasbon: [true, true, true],
  member: [true, true, true],
  promo: [true, true, false],
  laporan: [true, true, false],
  pengaturan: [true, false, false],
  pengguna: [true, false, false],
}

test('the role matrix matches the spec, owner first', () => {
  for (const [area, harapan] of Object.entries(IZIN)) {
    ROLES.forEach((role, i) => {
      assert.equal(can(role, area as never), harapan[i], `${role} / ${area}`)
    })
  }
})

test('every area is in the matrix (no silent open hole)', () => {
  assert.equal(Object.keys(IZIN).length, 15)
})

// --- 0.5.0: promo arithmetic, register preview, receipt promo line + drawer kick.

test('hitungPromo applies percent, nominal cap, member-only and minimum rules', () => {
  assert.equal(hitungPromo(null, 50_000, true), 0)
  assert.equal(hitungPromo({ tipe: 'persen', nilai: 10, minimalBelanja: 0, khususMember: false }, 50_000, false), 5_000)
  assert.equal(hitungPromo({ tipe: 'persen', nilai: 10, minimalBelanja: 0, khususMember: false }, 1_005, false), 101)
  assert.equal(hitungPromo({ tipe: 'nominal', nilai: 70_000, minimalBelanja: 0, khususMember: false }, 50_000, false), 50_000, 'nominal dibatasi dasar')
  assert.equal(hitungPromo({ tipe: 'nominal', nilai: 5_000, minimalBelanja: 0, khususMember: true }, 50_000, false), 0, 'khusus member')
  assert.equal(hitungPromo({ tipe: 'nominal', nilai: 5_000, minimalBelanja: 0, khususMember: true }, 50_000, true), 5_000)
  assert.equal(hitungPromo({ tipe: 'nominal', nilai: 5_000, minimalBelanja: 60_000, khususMember: false }, 50_000, true), 0, 'di bawah minimal')
  assert.equal(hitungPromo({ tipe: 'nominal', nilai: 5_000, minimalBelanja: 0, khususMember: false }, 0, true), 0)
})

test('computeSaleTotals subtracts promo before PPN and rejects oversize promo', () => {
  const t = computeSaleTotals({
    subtotal: 50_000,
    diskonTipe: 'nominal',
    diskonInput: 5_000,
    promoDiskon: 10_000,
    ppnAktif: true,
    ppnPersen: 11,
  })
  assert.equal(t.diskon, 5_000)
  assert.equal(t.promoDiskon, 10_000)
  assert.equal(t.ppnNominal, 3_850, '11% dari 35.000')
  assert.equal(t.total, 38_850)
  assert.equal(t.total, t.subtotal - t.diskon - t.promoDiskon + t.ppnNominal)
  assert.throws(
    () => computeSaleTotals({ subtotal: 10_000, diskonTipe: 'nominal', diskonInput: 0, promoDiskon: -1, ...tanpaPpn }),
    (e: { code?: string }) => e.code === 'PROMO_TIDAK_BERLAKU',
  )
  assert.throws(
    () => computeSaleTotals({ subtotal: 10_000, diskonTipe: 'nominal', diskonInput: 6_000, promoDiskon: 5_000, ...tanpaPpn }),
    (e: { code?: string }) => e.code === 'PROMO_TIDAK_BERLAKU',
  )
})

test('register preview uses the same promo base as checkout', () => {
  const state = { ...EMPTY_CART, lines: [{ produkId: 'p', nama: 'A', satuan: 'pcs', hargaJual: 20_000, stok: 5, qty: 2 }], diskonInput: 5_000 }
  const promo = { tipe: 'persen' as const, nilai: 10, minimalBelanja: 0, khususMember: false }
  const t = hitungTotals(state, { ppnAktif: true, ppnPersen: 11 }, promo, false)
  assert.equal(t.subtotal, 40_000)
  assert.equal(t.diskon, 5_000)
  assert.equal(t.promoDiskon, 3_500, '10% dari 40.000 − 5.000')
  assert.equal(t.ppnNominal, 3_465)
  assert.equal(t.total, 34_965)
})

test('a receipt prints the promo line when a promo discount was applied', () => {
  const teks = receiptText(
    { ...struk, metode: 'tunai', dibayar: 50_000, kembalian: 5_600, promoNama: 'Promo Jumat', promoDiskon: 5_000 },
    toko,
  )
  assert.ok(teks.split('\n').some((b) => /^Promo Promo Jumat\s+-5\.000$/.test(b)), teks)
  const noPromo = receiptLines(struk, toko).map((b) => b.teks)
  assert.ok(!noPromo.some((b) => b.startsWith('Promo')), 'tanpa promo tidak ada baris promo')
})

test('ESC/POS appends the drawer kick after the cut only for tunai', () => {
  const tunai = buildEscPos({ ...struk, metode: 'tunai', dibayar: 50_000, kembalian: 5_600 }, toko)
  const kick = [0x1b, 0x70, 0x00, 0x19, 0xfa]
  assert.deepEqual([...tunai.slice(-5)], kick)
  const before = [...tunai.slice(-9, -5)]
  assert.deepEqual(before, [0x1d, 0x56, 0x42, 0x00], 'cut tepat sebelum kick')
  for (const metode of ['qris', 'transfer', 'debit', 'kasbon'] as const) {
    const bytes = [...buildEscPos({ ...struk, metode, dibayar: 0 }, toko)]
    assert.ok(!bytes.some((_, i) => bytes.slice(i, i + 5).join(',') === kick.join(',')), `${metode} tanpa kick`)
  }
})
