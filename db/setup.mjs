#!/usr/bin/env node
// toko-pintar · database bootstrap.
//
//   node db/setup.mjs             # create/reconcile schema (idempotent)
//   node db/setup.mjs --seed      # schema, then reseed the demo dataset
//   node db/setup.mjs --verify    # reconciliation + dataset assertions
//   node db/setup.mjs --reset     # empty every table except app_settings
//
// Reads .env.local with a tiny parser (no dotenv dependency). Exit code 1 on
// any failure. No migration framework: schema.sql is written with `if not
// exists` / `create or replace` everywhere, so running it twice is a no-op.
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { neon } from '@neondatabase/serverless'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = new Set(process.argv.slice(2))
const wantSeed = args.has('--seed')
const wantVerify = args.has('--verify')
const wantReset = args.has('--reset')

/**
 * Delete-only reset: the shop row, its credentials and the users survive, so the
 * owner can drop the demo dataset without re-running /setup or losing access. Child tables first, one statement
 * per table so a failure names the table that blocked it.
 */
async function reset(sql) {
  const order = [
    'kasbon_payments',
    'kasbons',
    'kas_entries',
    'kas_closures',
    'stock_movements',
    'sale_lines',
    'sales',
    'promos',
    'bundle_items',
    'doc_counters',
    'products',
    'categories',
    'pelanggan',
  ]
  for (const t of order) await sql.query(`delete from ${t}`)
  console.log(`Reset: ${order.length} tabel dikosongkan, app_settings dipertahankan.`)
}

/** Parse KEY=value lines; ignores comments/blanks; strips one pair of quotes. */
function parseEnv(text) {
  const env = {}
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq < 1) continue
    const key = line.slice(0, eq).trim()
    let value = line.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    env[key] = value
  }
  return env
}

async function loadEnv() {
  try {
    const file = parseEnv(await readFile(join(ROOT, '.env.local'), 'utf8'))
    for (const [k, v] of Object.entries(file)) {
      if (!process.env[k]) process.env[k] = v
    }
  } catch {
    // No .env.local: fall back to the process environment (CI, Vercel).
  }
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL tidak ditemukan (isi .env.local atau environment).')
    process.exit(1)
  }
}

/**
 * Split a SQL file into statements on `;` outside strings, dollar-quoted
 * function bodies and comments. Comments are dropped, so the returned
 * statements are pure SQL.
 */
export function splitStatements(src) {
  const out = []
  let buf = ''
  let i = 0
  let state = 'plain'
  let blockDepth = 0
  let dollar = ''

  const push = () => {
    const stmt = buf.trim()
    if (stmt) out.push(stmt)
    buf = ''
  }

  while (i < src.length) {
    const c = src[i]
    const n = src[i + 1]

    if (state === 'line') {
      if (c === '\n') {
        buf += '\n'
        state = 'plain'
      }
      i++
      continue
    }

    if (state === 'block') {
      if (c === '/' && n === '*') {
        blockDepth++
        i += 2
        continue
      }
      if (c === '*' && n === '/') {
        blockDepth--
        i += 2
        if (blockDepth === 0) state = 'plain'
        continue
      }
      i++
      continue
    }

    if (state === 'single') {
      buf += c
      i++
      if (c === "'") {
        if (n === "'") {
          buf += n
          i++
        } else {
          state = 'plain'
        }
      }
      continue
    }

    if (state === 'double') {
      buf += c
      i++
      if (c === '"') {
        if (n === '"') {
          buf += n
          i++
        } else {
          state = 'plain'
        }
      }
      continue
    }

    if (state === 'dollar') {
      if (src.startsWith(dollar, i)) {
        buf += dollar
        i += dollar.length
        state = 'plain'
      } else {
        buf += c
        i++
      }
      continue
    }

    // plain
    if (c === '-' && n === '-') {
      state = 'line'
      i += 2
      continue
    }
    if (c === '/' && n === '*') {
      state = 'block'
      blockDepth = 1
      i += 2
      continue
    }
    if (c === "'") {
      state = 'single'
      buf += c
      i++
      continue
    }
    if (c === '"') {
      state = 'double'
      buf += c
      i++
      continue
    }
    if (c === '$') {
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(src.slice(i))
      if (m) {
        dollar = m[0]
        state = 'dollar'
        buf += dollar
        i += dollar.length
        continue
      }
    }
    if (c === ';') {
      push()
      i++
      continue
    }
    buf += c
    i++
  }
  push()
  if (state !== 'plain') {
    throw new Error(`SQL tidak seimbang (state: ${state}) — periksa kutipan/komentar.`)
  }
  return out
}

function pgError(e) {
  const parts = []
  if (e?.code) parts.push(`code ${e.code}`)
  if (e?.constraint) parts.push(`constraint ${e.constraint}`)
  if (e?.detail) parts.push(e.detail)
  return parts.length ? `${e.message} (${parts.join(', ')})` : String(e?.message ?? e)
}

async function runFile(sql, name, { atomic }) {
  const text = await readFile(join(ROOT, 'db', name), 'utf8')
  const statements = splitStatements(text)
  if (!statements.length) {
    console.log(`${name}: tidak ada statement.`)
    return
  }
  if (atomic) {
    // One transaction: a failure leaves nothing behind (important for seed).
    await sql.transaction(statements.map((s) => sql.query(s, [])))
  } else {
    for (let idx = 0; idx < statements.length; idx++) {
      try {
        await sql.query(statements[idx], [])
      } catch (e) {
        throw new Error(`${name} statement #${idx + 1}: ${pgError(e)}`)
      }
    }
  }
  console.log(`${name}: ${statements.length} statement dijalankan.`)
}

const TJ = "(now() at time zone 'Asia/Jakarta')::date"

/** Each check: { nama, detail, ok }. */
async function verify(sql) {
  const checks = []
  const add = (nama, ok, detail) => checks.push({ nama, ok, detail })

  const one = async (query, params = []) => (await sql.query(query, params))[0]

  const selisih = Number(
    (await one('select count(*)::int as n from v_stok_rekonsiliasi where selisih <> 0')).n,
  )
  add('v_stok_rekonsiliasi tanpa selisih', selisih === 0, `${selisih} baris selisih`)

  const drift = Number(
    (
      await one(`select count(*)::int as n from products p
                  where p.stok <> (select coalesce(sum(qty_delta), 0)
                                     from stock_movements m where m.produk_id = p.id)`)
    ).n,
  )
  add('cache stok = ledger', drift === 0, `${drift} produk menyimpang`)

  const counter = Number(
    (
      await one(`select count(*)::int as n from sales s
                  left join doc_counters dc on dc.kunci = 'struk:' || to_char(s.tanggal, 'YYYY-MM-DD')
                  where dc.nilai is null or dc.nilai < right(s.no_struk, 4)::int`)
    ).n,
  )
  add('doc_counters menutup semua no_struk', counter === 0, `${counter} no_struk tak tercatat`)

  const today = Number(
    (
      await one(
        `select count(*)::int as n from sales where tanggal = ${TJ} and status = 'selesai'`,
      )
    ).n,
  )
  add('penjualan hari ini ≥ 15', today >= 15, `${today} transaksi selesai`)

  const saldo = String(
    (
      await one(`select coalesce(sum(case arah when 'masuk' then nominal else -nominal end), 0)::bigint as n
                   from kas_entries`)
    ).n,
  )
  add('saldo kas ≠ 0', Number(saldo) !== 0, `saldo ${saldo}`)

  const low = Number(
    (
      await one(
        `select count(*)::int as n from products where not arsip and stok <= stok_minimum`,
      )
    ).n,
  )
  add('produk stok rendah ≥ 1', low >= 1, `${low} produk ≤ stok minimum`)

  const habis = Number(
    (await one(`select count(*)::int as n from products where not arsip and stok = 0`)).n,
  )
  add('produk stok nol ≥ 2', habis >= 2, `${habis} produk habis`)

  const kasbon = Number(
    (await one(`select count(*)::int as n from kasbons where status = 'aktif' and sisa > 0`)).n,
  )
  add('kasbon aktif ≥ 1', kasbon >= 1, `${kasbon} kasbon aktif`)

  const pelanggan = Number((await one('select count(*)::int as n from pelanggan')).n)
  add('pelanggan ≥ 8', pelanggan >= 8, `${pelanggan} pelanggan`)

  const produk = Number(
    (await one('select count(*)::int as n from products where not arsip')).n,
  )
  add('produk aktif ≥ 40', produk >= 40, `${produk} produk aktif`)

  const pemilik = Number(
    (await one(`select count(*)::int as n from users where role = 'pemilik' and not arsip`)).n,
  )
  add('minimal satu pemilik aktif', pemilik >= 1, `${pemilik} pemilik`)

  const emailGanda = Number(
    (
      await one(`select count(*)::int as n from (
                   select lower(email) from users
                    where not arsip
                    group by lower(email) having count(*) > 1
                 ) d`)
    ).n,
  )
  add('tidak ada email ganda', emailGanda === 0, `${emailGanda} email dipakai bersama`)

  const margin = Number(
    (
      await one(`select count(*)::int as n from sales s
                  where s.status = 'selesai'
                    and s.subtotal <> (select coalesce(sum(subtotal), 0) from sale_lines where sale_id = s.id)`)
    ).n,
  )
  add('subtotal penjualan = jumlah baris', margin === 0, `${margin} penjualan tidak cocok`)

  const totalPromo = Number(
    (
      await one(`select count(*)::int as n from sales
                  where total <> subtotal - diskon - promo_diskon + ppn_nominal`)
    ).n,
  )
  add('total penjualan = subtotal - diskon - promo + ppn', totalPromo === 0, `${totalPromo} penjualan tidak cocok`)

  const bundleKosong = Number(
    (
      await one(`select count(*)::int as n from products p
                  where p.is_bundle
                    and not exists (select 1 from bundle_items b where b.produk_id = p.id)`)
    ).n,
  )
  add('bundel punya komponen', bundleKosong === 0, `${bundleKosong} bundel tanpa komponen`)

  const barcodeGanda = Number(
    (
      await one(`select count(*)::int as n from (
                   select lower(barcode) from products
                    where barcode <> '' and not arsip
                    group by lower(barcode) having count(*) > 1
                 ) d`)
    ).n,
  )
  add('barcode aktif unik', barcodeGanda === 0, `${barcodeGanda} barcode ganda`)

  const width = Math.max(...checks.map((c) => c.nama.length))
  for (const c of checks) {
    console.log(`${c.ok ? 'OK  ' : 'GAGAL'}  ${c.nama.padEnd(width)}  ${c.detail}`)
  }

  const counts = await sql.query(
    `select 'produk' as tabel, count(*)::int as n from products
     union all select 'pelanggan', count(*)::int from pelanggan
     union all select 'penjualan', count(*)::int from sales
     union all select 'baris penjualan', count(*)::int from sale_lines
     union all select 'pergerakan stok', count(*)::int from stock_movements
     union all select 'kas', count(*)::int from kas_entries
     union all select 'kasbon', count(*)::int from kasbons
     union all select 'pembayaran kasbon', count(*)::int from kasbon_payments
     union all select 'tutup kas', count(*)::int from kas_closures`,
  )
  console.log('')
  const w = Math.max(...counts.map((r) => r.tabel.length))
  for (const r of counts) console.log(`${r.tabel.padEnd(w)}  ${String(r.n).padStart(6)}`)

  const failed = checks.filter((c) => !c.ok)
  console.log('')
  if (failed.length) {
    console.log(`VERIFY GAGAL: ${failed.length} dari ${checks.length} pemeriksaan.`)
    return false
  }
  console.log(`VERIFY OK: ${checks.length} pemeriksaan lulus.`)
  return true
}

async function main() {
  await loadEnv()
  const sql = neon(process.env.DATABASE_URL)

  if (wantVerify) {
    const ok = await verify(sql)
    if (!ok) process.exit(1)
    return
  }

  if (wantReset) {
    await runFile(sql, 'schema.sql', { atomic: false })
    await reset(sql)
    return
  }

  await runFile(sql, 'schema.sql', { atomic: false })
  if (wantSeed) {
    await runFile(sql, 'seed.sql', { atomic: true })
  }
  console.log('Selesai.')
}

if (process.argv[1] && process.argv[1].endsWith('setup.mjs')) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  })
}
