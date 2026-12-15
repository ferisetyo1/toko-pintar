// One end-to-end pass over the sale flow, over real HTTP: log in with the seeded
// owner account, read a product page, post `createSale` through the server-action
// endpoint, then read the receipt page. Skipped unless a running server is
// configured (`BASE_URL`) and the DB is reachable for the row assertions.
//
// Discovery is runtime: the server-action id is a build hash, so it is read from
// the `createServerReference("<id>", …, "<name>")` call inside the page's own JS
// chunks. Nothing here hard-codes a build artifact or a production URL.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { lib } from '../helpers/ts.ts'
import { DB_TERSEDIA, SKIP_DB, baca, db, type Run, withCleanup } from '../helpers/db.ts'

const BASE = (process.env.BASE_URL ?? '').replace(/\/+$/, '')
const EMAIL = process.env.TEST_EMAIL ?? ''
const SANDI = process.env.TEST_PASSWORD ?? ''
const AKTIF = Boolean(BASE && EMAIL && SANDI && process.env.DATABASE_URL?.trim())

const SKIP_HTTP = AKTIF
  ? false
  : 'HTTP tidak dikonfigurasi: set BASE_URL, TEST_EMAIL, dan TEST_PASSWORD (lihat tests/README.md)'
const SKIP = !DB_TERSEDIA ? SKIP_DB : SKIP_HTTP

type Checkout = typeof import('../../src/lib/sales-checkout.ts')

const teks = (html: string) => html.replace(/<[^>]+>/g, ' ')

/** Scripts the page loads, made absolute. */
function skrip(html: string): string[] {
  const out = new Set<string>()
  for (const m of html.matchAll(/src="(\/_next\/static\/[^"]+?\.js[^"]*)"/g)) {
    out.add(BASE + m[1].replace(/&amp;/g, '&'))
  }
  return [...out]
}

/** `name → action id`, read from the served chunks. */
async function aksi(html: string, nama: string): Promise<string> {
  const peta = new Map<string, string>()
  for (const url of skrip(html)) {
    const js = await fetch(url).then((r) => r.text())
    for (const m of js.matchAll(/"([0-9a-f]{40,44})"/g)) {
      const mulai = m.index ?? 0
      const tutup = js.indexOf(');', mulai)
      // An action reference is `createServerReference("id", …callServer, …,
      // findSourceMapURL, "name")`; dev and prod differ only in how the helpers
      // are spelled, so the id and the last string before `)` are the stable bits.
      if (tutup < 0 || tutup - mulai > 4_000) continue
      const args = js.slice(mulai, tutup)
      const strings = [...args.matchAll(/"([^"\\]{1,80})"/g)].map((x) => x[1])
      const akhir = strings[strings.length - 1]
      if (/^[A-Za-z0-9_]+$/.test(akhir)) peta.set(akhir, m[1])
    }
    if (peta.has(nama)) break
  }
  const id = peta.get(nama)
  assert.ok(id, `id server action "${nama}" ditemukan di chunk halaman`)
  return id
}

/** POST a server action the way the client does: JSON args, `Next-Action` header. */
async function panggil(url: string, id: string, args: unknown[], cookie?: string) {
  const res = await fetch(url, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      'content-type': 'text/plain;charset=UTF-8',
      'next-action': id,
      accept: 'text/x-component',
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(args),
  })
  const body = await res.text()
  const setCookie = res.headers.getSetCookie?.() ?? []
  const sesi = setCookie.map((c) => c.split(';')[0]).filter((c) => c.startsWith('tp_session='))
  return { res, body, sesi }
}

test(
  'a sale posted over HTTP lands one sale, one keluar, one kas masuk, and a receipt page',
  { skip: SKIP },
  async () => {
    const nama = 'a sale posted over HTTP lands one sale, one keluar, one kas masuk, and a receipt page'

    await withCleanup(nama, async (run: Run) => {
    const { sql } = await db()
    const { computeSaleTotals } = await lib<Checkout>('sales-checkout')

    // 1. Login with the seeded owner account. A failed login is a configuration error, not
    //    a silent skip: the test would otherwise pass having exercised nothing.
    const masuk = await fetch(`${BASE}/masuk`).then((r) => r.text())
    const login = await panggil(`${BASE}/masuk`, await aksi(masuk, 'login'), [
      { email: EMAIL, password: SANDI, next: '/kasir' },
    ])
    assert.ok(
      login.sesi.length === 1,
      `login diterima (status ${login.res.status}): ${teks(login.body).slice(0, 300)}`,
    )
    const cookie = login.sesi[0]

    // 2. Read the product list over HTTP and take one sellable row from the DB.
    const [[produk]] = await baca([
      sql`select id, sku, nama, harga_jual, stok from products
           where not arsip and stok >= 2
           order by sku limit 1`,
    ])
    assert.ok(produk, 'ada produk seed yang bisa dijual')
    run.pakaiProduk(produk.id)

    const daftar = await fetch(`${BASE}/produk?q=${encodeURIComponent(produk.sku)}`, {
      headers: { cookie },
    }).then((r) => r.text())
    assert.ok(daftar.includes(produk.sku), `/produk memuat ${produk.sku} untuk sesi yang login`)

    // 3. Post the sale through the action endpoint.
    const kasir = await fetch(`${BASE}/kasir`, { headers: { cookie } }).then((r) => r.text())
    const kunci = randomUUID()
    const qty = 1
    const dibayar = produk.harga_jual * 2 + 100_000
    const jual = await panggil(`${BASE}/kasir`, await aksi(kasir, 'createSale'), [
      {
        lines: [{ produkId: produk.id, qty }],
        diskonTipe: 'nominal',
        diskonInput: 0,
        metode: 'tunai',
        dibayar,
        idempotencyKey: kunci,
      },
    ], cookie)
    assert.ok(
      jual.res.status < 400,
      `createSale diterima (status ${jual.res.status}): ${teks(jual.body).slice(0, 400)}`,
    )

    // 4. The DB proves it, keyed by the intent we sent.
    const [saleRows, movRows, kasRows, produkRows] = await baca([
      sql`select id, no_struk, subtotal, total, dibayar, kembalian, status
            from sales where idempotency_key = ${kunci}`,
      sql`select jenis, qty_delta, ref_type from stock_movements
           where ref_id = (select id from sales where idempotency_key = ${kunci})`,
      sql`select arah, kategori, nominal from kas_entries
           where ref_id = (select id from sales where idempotency_key = ${kunci})`,
      sql`select stok from products where id = ${produk.id}`,
    ])
    const sale = (saleRows as any[])[0]
    assert.ok(sale, 'penjualan tersimpan sekali untuk satu idempotency key')
    run.sale(sale.id)
    assert.match(sale.no_struk, /^TP-\d{8}-\d{4}$/, 'no_struk dari counter harian')

    const setelan = (await baca([
      sql`select ppn_aktif, ppn_persen from app_settings where id = 'toko'`,
    ]))[0] as any[]
    const harap = computeSaleTotals({
      subtotal: produk.harga_jual * qty,
      diskonTipe: 'nominal',
      diskonInput: 0,
      ppnAktif: Boolean(setelan[0].ppn_aktif),
      ppnPersen: setelan[0].ppn_persen,
    })
    assert.equal(sale.subtotal, harap.subtotal)
    assert.equal(sale.total, harap.total, 'total HTTP = rumus JS untuk setelan toko saat itu')
    assert.equal(sale.dibayar, dibayar)
    assert.equal(sale.kembalian, dibayar - harap.total)
    assert.equal(sale.status, 'selesai')

    const movements = movRows as any[]
    assert.equal(movements.length, 1, 'satu keluar per baris')
    assert.equal(movements[0].jenis, 'keluar')
    assert.equal(movements[0].qty_delta, -qty)

    const kas = kasRows as any[]
    assert.equal(kas.length, 1, 'satu kas masuk untuk penjualan tunai')
    assert.equal(kas[0].arah, 'masuk')
    assert.equal(kas[0].nominal, harap.total, 'laci menerima total, bukan uang yang diserahkan')

    assert.equal((produkRows as any[])[0].stok, produk.stok - qty, 'stok turun satu')

    // 5. The receipt page renders the same struk number.
    const struk = await fetch(`${BASE}/struk/${sale.id}`, { headers: { cookie } })
    const html = await struk.text()
    assert.equal(struk.status, 200, 'halaman struk bisa dibuka')
    assert.ok(html.includes(sale.no_struk), `/struk menampilkan ${sale.no_struk}`)
    })
  },
)

