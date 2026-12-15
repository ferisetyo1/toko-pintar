// Shared DB harness for the flows that move money.
//
// Isolation is *cleanup*, not rollback: `@neondatabase/serverless` speaks HTTP,
// so there is no interactive session to BEGIN/ROLLBACK (architecture §9, ticket
// 11 decision (b)). Every test creates its own rows keyed by a UUID and
// `withCleanup` deletes exactly those rows in FK order — kasbon_payments →
// kas_entries → kasbons → stock_movements → sale_lines → sales → pelanggan →
// products — in one batch that is itself a transaction, so a failed cleanup
// leaves nothing half-deleted.
//
// Nothing truncates and nothing asserts on a raw global count: the shared dev
// branch holds the seeded shop (≈40 products, ≈800 sales) and `node --test` runs
// test files in parallel processes, so a plain count would race other files. The
// snapshot below counts only rows that existed before this file's first test
// (`created_at < T0`, T0 read from the DB clock), which no other test can move.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { lib } from './ts.ts'

export const DB_TERSEDIA = Boolean(process.env.DATABASE_URL?.trim())
export const SKIP_DB = 'DB tidak dikonfigurasi: DATABASE_URL kosong'

export interface Db {
  sql: any
  readBatch: (q: any[]) => Promise<any[][]>
  runBatch: (q: any[], o?: any) => Promise<any[][]>
  dbError: (e: unknown) => { code: string; message: string }
}

let mod: Db | null = null

/** The app's client, loaded lazily: `src/lib/db.ts` throws at import without env. */
export async function db(): Promise<Db> {
  if (!DB_TERSEDIA) throw new Error(SKIP_DB)
  mod ??= await lib<Db>('db')
  return mod
}

/** One round trip for several reads (the driver charges per request, not per statement). */
export async function baca(queries: any[]): Promise<any[][]> {
  const { readBatch } = await db()
  return readBatch(queries)
}

/** One transaction for several writes. */
export async function tulis(queries: any[]): Promise<any[][]> {
  const { runBatch } = await db()
  return runBatch(queries)
}

/**
 * A DB test: registers normally when `DATABASE_URL` is set, otherwise registers
 * as skipped with the ticket's message (a skip never fails the run).
 */
export function dbTest(nama: string, fn: () => Promise<void>): void {
  test(nama, { skip: DB_TERSEDIA ? false : SKIP_DB }, async () => {
    await fn()
  })
}

let t0Cache: string | null = null

/** Server clock at the start of this file: the line between "seed" and "ours". */
async function t0(): Promise<string> {
  if (t0Cache) return t0Cache
  const [rows] = await baca([(await db()).sql`select now()::text as t`])
  t0Cache = String((rows as { t: string }[])[0].t)
  return t0Cache
}

export type Snapshot = Record<string, number>

const TABEL_BERWAKTU = [
  'products',
  'pelanggan',
  'sales',
  'stock_movements',
  'kas_entries',
  'kasbons',
  'kasbon_payments',
  'kas_closures',
] as const

/**
 * Shape of the shop as it was *before this file started*: one `count(*)` per
 * table over rows older than T0, plus the shop-wide reconciliation mismatch
 * count and the pre-existing drawer. Immune to other test files, which can only
 * add rows newer than T0.
 */
function potret(sql: any, t: string): any {
  const kolom = TABEL_BERWAKTU.map(
    (tb) => `(select count(*)::int from ${tb} where created_at < $1::timestamptz) as ${tb}`,
  )
  return sql.query(
    `select ${kolom.join(', ')},
            (select count(*)::int from sale_lines l
               join sales s on s.id = l.sale_id
              where s.created_at < $1::timestamptz) as sale_lines,
            (select count(*)::int from v_stok_rekonsiliasi where selisih <> 0) as selisih_stok,
            (select coalesce(sum(case when arah = 'masuk' then nominal else -nominal end), 0)::bigint
               from kas_entries where created_at < $1::timestamptz)::text as saldo_kas`,
    [t],
  )
}

function keSnapshot(rows: unknown): Snapshot {
  const row = (rows as Record<string, unknown>[])[0] ?? {}
  const out: Snapshot = {}
  for (const [k, v] of Object.entries(row)) out[k] = Number(v)
  return out
}

export async function snapshot(): Promise<Snapshot> {
  const { sql } = await db()
  const [rows] = await baca([potret(sql, await t0())])
  return keSnapshot(rows)
}

/** Rows the test owns; `withCleanup` deletes them in FK order. */
export class Run {
  readonly sql: any
  readonly mulai = new Date()
  saleIds: string[] = []
  kasbonIds: string[] = []
  kasEntryIds: string[] = []
  pelangganIds: string[] = []
  produkIds: string[] = []
  promoIds: string[] = []
  /** Seeded rows the test touched: cleanup removes the movements it added. */
  dipakaiProduk: string[] = []
  /** Any `ref_id` the test's own batches wrote (kulakan ids, opname ids). */
  refIds: string[] = []
  closureTanggal: string[] = []

  constructor(sql: any) {
    this.sql = sql
  }

  sale(...id: string[]): void {
    this.saleIds.push(...id)
  }
  kasbon(...id: string[]): void {
    this.kasbonIds.push(...id)
  }
  kasEntry(...id: string[]): void {
    this.kasEntryIds.push(...id)
  }
  pelanggan(...id: string[]): void {
    this.pelangganIds.push(...id)
  }
  produk(...id: string[]): void {
    this.produkIds.push(...id)
  }
  promo(...id: string[]): void {
    this.promoIds.push(...id)
  }
  pakaiProduk(...id: string[]): void {
    this.dipakaiProduk.push(...id)
  }
  ref(...id: string[]): void {
    this.refIds.push(...id)
  }
  closure(...tanggal: string[]): void {
    this.closureTanggal.push(...tanggal)
  }

  async cleanup(): Promise<void> {
    const { sql } = await db()
    const sale = this.saleIds
    const kasbon = this.kasbonIds
    const kas = [...this.saleIds, ...this.kasbonIds, ...this.refIds]
    const mov = [...this.saleIds, ...this.refIds]

    await tulis([
      // 1. payments (FK → kasbons, kas_entries)
      sql`delete from kasbon_payments
           where kasbon_id = any(${kasbon}::text[])
              or kasbon_id in (select id from kasbons where sale_id = any(${sale}::text[]))`,
      // 2. kas rows: by ref (sale masuk, void, kasbon lunas, kulakan) and by id
      sql`delete from kas_entries where ref_id = any(${kas}::text[])`,
      sql`delete from kas_entries where id = any(${this.kasEntryIds}::text[])`,
      // 3. kasbons before sales: kasbons.sale_id has no cascade
      sql`delete from kasbons
           where id = any(${kasbon}::text[]) or sale_id = any(${sale}::text[])`,
      // 4. ledger rows of this test's products and refs
      sql`delete from stock_movements
           where produk_id = any(${this.produkIds}::text[]) or ref_id = any(${mov}::text[])`,
      // 5. movements a test wrote on a seeded product, bounded by the test start
      sql`delete from stock_movements
           where produk_id = any(${this.dipakaiProduk}::text[]) and created_at >= ${this.mulai}`,
      // 6. lines, then the sales that own them
      sql`delete from sale_lines where sale_id = any(${sale}::text[])`,
      sql`delete from sales where id = any(${sale}::text[])`,
      // 6b. promos created by the test
      sql`delete from promos where id = any(${this.promoIds}::text[])`,
      // 6c. bundle links before the products they reference
      sql`delete from bundle_items
           where produk_id = any(${this.produkIds}::text[])
              or komponen_id = any(${this.produkIds}::text[])`,
      // 7. closures opened by the close test
      sql`delete from kas_closures where tanggal = any(${this.closureTanggal}::text[]::date[])`,
      // 8. seeded products: cache recomputed from the remaining ledger
      sql`update products p
             set stok = coalesce((select sum(qty_delta) from stock_movements m
                                   where m.produk_id = p.id), 0)::int
           where p.id = any(${this.dipakaiProduk}::text[])`,
      // 9. the test's own fixtures
      sql`delete from pelanggan where id = any(${this.pelangganIds}::text[])`,
      sql`delete from products where id = any(${this.produkIds}::text[])`,
    ])
  }

  /** Proof that nothing the test created survived cleanup. All counts must be 0. */
  sisaQuery(sql: any): any {
    return sql`select
            (select count(*)::int from sales where id = any(${this.saleIds}::text[])) as sales,
            (select count(*)::int from sale_lines where sale_id = any(${this.saleIds}::text[])) as sale_lines,
            (select count(*)::int from stock_movements
              where produk_id = any(${this.produkIds}::text[])
                 or ref_id = any(${[...this.saleIds, ...this.refIds]}::text[])) as stock_movements,
            (select count(*)::int from kas_entries
              where id = any(${this.kasEntryIds}::text[])
                 or ref_id = any(${[...this.saleIds, ...this.kasbonIds, ...this.refIds]}::text[])) as kas_entries,
            (select count(*)::int from kasbons
              where id = any(${this.kasbonIds}::text[]) or sale_id = any(${this.saleIds}::text[])) as kasbons,
            (select count(*)::int from kasbon_payments where kasbon_id = any(${this.kasbonIds}::text[])) as kasbon_payments,
            (select count(*)::int from kas_closures where tanggal = any(${this.closureTanggal}::text[]::date[])) as kas_closures,
            (select count(*)::int from products where id = any(${this.produkIds}::text[])) as products,
            (select count(*)::int from promos where id = any(${this.promoIds}::text[])) as promos,
            (select count(*)::int from bundle_items
              where produk_id = any(${this.produkIds}::text[])
                 or komponen_id = any(${this.produkIds}::text[])) as bundle_items,
            (select count(*)::int from pelanggan where id = any(${this.pelangganIds}::text[])) as pelanggan`
  }
}

/**
 * Runs `fn` against a fresh `Run`, deletes everything it created, then proves
 * the shop is the same shape it had before this file started and that none of
 * the test's rows survived. A failure inside `fn` is rethrown after cleanup, so
 * a broken flow still leaves no debris on the shared branch.
 */
export async function withCleanup(nama: string, fn: (run: Run) => Promise<void>): Promise<void> {
  const { sql } = await db()
  const sebelum = await snapshot()
  const run = new Run(sql)
  let gagal: unknown = null
  try {
    await fn(run)
  } catch (e) {
    gagal = e
  }
  try {
    await run.cleanup()
  } catch (e) {
    gagal ??= e
  }
  const [potretRows, sisaRows] = await baca([potret(sql, await t0()), run.sisaQuery(sql)])
  if (gagal) throw gagal
  const sisa = keSnapshot(sisaRows)
  assert.deepEqual(
    sisa,
    Object.fromEntries(Object.keys(sisa).map((k) => [k, 0])),
    `${nama}: tidak ada baris uji yang tertinggal`,
  )
  assert.deepEqual(
    keSnapshot(potretRows),
    sebelum,
    `${nama}: bentuk toko kembali seperti sebelum uji`,
  )
}

/** Stock cache and ledger sum for one product, in one read. */
export async function stokProduk(ids: string[]): Promise<Record<string, { stok: number; ledger: number }>> {
  const { sql } = await db()
  const [rows] = await baca([
    sql`select produk_id, nama, stok_cache, stok_ledger from v_stok_rekonsiliasi
         where produk_id = any(${ids}::text[])`,
  ])
  const isi = (rows as { produk_id: string; nama: string; stok_cache: number; stok_ledger: number }[]).map(
    (r) => ({
      produkId: r.produk_id,
      nama: r.nama,
      stok: Number(r.stok_cache),
      ledger: Number(r.stok_ledger),
    }),
  )
  // The invariant is checked wherever it is read: the cache is the ledger (ADR 0003).
  for (const p of isi) {
    assert.equal(p.stok, p.ledger, `cache stok = ledger untuk ${p.nama} (${p.produkId})`)
  }
  return Object.fromEntries(isi.map((p) => [p.produkId, { stok: p.stok, ledger: p.ledger }]))
}

export interface ProdukUji {
  nama?: string
  hargaJual?: number
  hargaModal?: number
  stok?: number
}

/**
 * Fixtures in one round trip: product rows plus their opening `awal` movement,
 * so the ledger matches the cache from the first assertion.
 */
export async function buatProduk(run: Run, opts: ProdukUji | ProdukUji[]): Promise<string> {
  const daftar = Array.isArray(opts) ? opts : [opts]
  const { sql } = await db()
  const ids = daftar.map(() => randomUUID())
  const baris = daftar.map((o, i) => {
    const stok = o.stok ?? 10
    return {
      id: ids[i],
      sku: `UJI-${ids[i].slice(0, 8).toUpperCase()}`,
      nama: o.nama ?? `Uji ${ids[i].slice(0, 6)}`,
      hargaJual: o.hargaJual ?? 10_000,
      hargaModal: o.hargaModal ?? 6_000,
      stok,
    }
  })
  await tulis([
    sql`insert into products (id, sku, nama, satuan, harga_jual, harga_modal, stok, stok_minimum)
        select * from unnest(${baris.map((b) => b.id)}::text[], ${baris.map((b) => b.sku)}::text[],
                             ${baris.map((b) => b.nama)}::text[], ${baris.map(() => 'pcs')}::text[],
                             ${baris.map((b) => b.hargaJual)}::int[], ${baris.map((b) => b.hargaModal)}::int[],
                             ${baris.map((b) => b.stok)}::int[], ${baris.map(() => 0)}::int[])
             as t(id, sku, nama, satuan, harga_jual, harga_modal, stok, stok_minimum)`,
    sql`insert into stock_movements (id, produk_id, jenis, qty_delta, stok_setelah, ref_type, ref_id, keterangan)
        select gen_random_uuid(), p.id, 'masuk', p.stok, p.stok, 'awal', p.id, 'Stok awal uji'
          from products p
         where p.id = any(${ids}::text[]) and p.stok > 0`,
  ])
  run.produk(...ids)
  return ids[0]
}

export async function buatPelanggan(run: Run, i: { nama?: string; telepon?: string } = {}): Promise<string> {
  const { sql } = await db()
  const id = randomUUID()
  await tulis([
    sql`insert into pelanggan (id, nama, telepon, catatan)
        values (${id}, ${i.nama ?? `Uji ${id.slice(0, 6)}`}, ${i.telepon ?? ''}, '')`,
  ])
  run.pelanggan(id)
  return id
}

export interface Pengaturan {
  ppn_aktif: boolean
  ppn_persen: number
  izinkan_stok_minus: boolean
}

/**
 * Flips a shop-wide setting for the duration of `fn` and puts the owner's value
 * back in `finally` — `app_settings` is one row shared with the live shop.
 */
export async function withPengaturan(ubah: Partial<Pengaturan>, fn: () => Promise<void>): Promise<void> {
  const { sql } = await db()
  // A settings flip is shop-wide, and a parallel test file posting a sale would
  // read the flipped value and compute a different total. The same lock the
  // cash flows take keeps the window exclusive.
  await denganKunci(async () => {
    const [rows] = await baca([
      sql`select ppn_aktif, ppn_persen, izinkan_stok_minus from app_settings where id = 'toko'`,
    ])
    const asli = (rows as Pengaturan[])[0]
    assert.ok(asli, 'app_settings harus ada: jalankan `npm run db:seed` di branch dev')
    const pakai: Pengaturan = { ...asli, ...ubah }
    const simpan = (p: Pengaturan) =>
      sql`update app_settings
             set ppn_aktif = ${p.ppn_aktif}, ppn_persen = ${p.ppn_persen},
                 izinkan_stok_minus = ${p.izinkan_stok_minus}, updated_at = now()
           where id = 'toko'`
    try {
      await tulis([simpan(pakai)])
      await fn()
    } finally {
      await tulis([simpan(asli)])
    }
  })
}

/** Rupiah columns come back as numbers, bigint sums as strings. */
export const angka = (v: unknown): number => Number(v ?? 0)

// ---------------------------------------------------------------------------
// Cross-process mutex.
//
// One row is shared by every test that runs in parallel: `app_settings`. A test
// that creates today's `kas_closures` row makes *every* guarded cash post in
// every other file fail with SUDAH_DITUTUP, and a test that pays a kasbon while
// another holds that closure would flake. `node --test` runs files in separate
// processes, so the mutex is a lock file: cheap, and only held for the batches
// that need it (a guarded cash post, or the whole closure test).
import { closeSync, openSync, rmSync, statSync, writeSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const LOCK = join(tmpdir(), 'toko-pintar-uji.lock')
const LOCK_BASI_MS = 60_000

const tidur = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Reentrant inside one process: a test that holds the lock may call another. */
let kedalaman = 0

export async function denganKunci<T>(fn: () => Promise<T>): Promise<T> {
  if (kedalaman > 0) {
    kedalaman += 1
    try {
      return await fn()
    } finally {
      kedalaman -= 1
    }
  }
  const batas = Date.now() + 30_000
  for (;;) {
    try {
      const fd = openSync(LOCK, 'wx')
      writeSync(fd, String(process.pid))
      closeSync(fd)
      break
    } catch {
      // Stale lock from a killed run: older than a minute, take it over.
      try {
        if (Date.now() - statSync(LOCK).mtimeMs > LOCK_BASI_MS) rmSync(LOCK, { force: true })
      } catch {
        // the holder released between the open and the stat
      }
      if (Date.now() > batas) throw new Error('kunci uji tidak didapat dalam 30 detik')
      await tidur(50)
    }
  }
  kedalaman = 1
  try {
    return await fn()
  } finally {
    kedalaman = 0
    rmSync(LOCK, { force: true })
  }
}

export interface SaleIsi {
  sale: any
  lines: any[]
  movements: any[]
  kas: any[]
  kasbons: any[]
}

/** The rows one sale owns: header, lines, stock movements, kas and kasbon. */
export async function bacaSale(saleId: string): Promise<SaleIsi> {
  const { sql } = await db()
  const [sale, lines, movements, kas, kasbons] = await baca([
    sql`select * from sales where id = ${saleId}`,
    sql`select * from sale_lines where sale_id = ${saleId} order by produk_id`,
    sql`select * from stock_movements where ref_id = ${saleId} order by ref_type, created_at`,
    sql`select * from kas_entries where ref_id = ${saleId} order by created_at`,
    sql`select * from kasbons where sale_id = ${saleId}`,
  ])
  return {
    sale: (sale as any[])[0],
    lines: lines as any[],
    movements: movements as any[],
    kas: kas as any[],
    kasbons: kasbons as any[],
  }
}

/** Net of the cash book, bigint as a number. */
export async function saldoKas(): Promise<number> {
  const { sql } = await db()
  const [rows] = await baca([
    sql`select coalesce(sum(case when arah = 'masuk' then nominal else -nominal end), 0)::bigint as n
          from kas_entries`,
  ])
  return angka((rows as { n: string }[])[0]?.n)
}
