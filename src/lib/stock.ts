// lib/stock — the stock ledger: opname (`koreksi`), kulakan (`masuk`), the
// movement history, low-stock list, reconciliation and stock valuation.
// Every cache write happens next to its movement, in one batch (ADR 0003).
import { randomUUID } from 'node:crypto'
import { AppError, dbError, runBatch, sql } from './db'
import { businessDate } from './date'
import type { ProductRow } from './products'

export interface MovementRow {
  id: string
  produkId: string
  produkNama: string
  sku: string
  satuan: string
  jenis: 'masuk' | 'keluar' | 'koreksi'
  qtyDelta: number
  stokSetelah: number
  hargaModalSatuan: number | null
  refType: 'penjualan' | 'kulakan' | 'opname' | 'void' | 'awal'
  refId: string | null
  keterangan: string
  createdAt: string
}

export interface MovementFilter {
  produkId?: string
  from?: string
  to?: string
  limit: number
  offset: number
}

export interface KulakanInput {
  lines: { produkId: string; qty: number; hargaSatuan: number }[]
  catatan: string
  idempotencyKey: string
}

export interface ReconciliationRow {
  produkId: string
  nama: string
  stokCache: number
  stokLedger: number
  selisih: number
}

const iso = (v: string | Date): string => (v instanceof Date ? v.toISOString() : String(v ?? ''))

interface MovementDbRow {
  id: string
  produk_id: string
  produk_nama: string
  sku: string
  satuan: string
  jenis: MovementRow['jenis']
  qty_delta: number
  stok_setelah: number
  harga_modal_satuan: number | null
  ref_type: MovementRow['refType']
  ref_id: string | null
  keterangan: string
  created_at: string | Date
}

function toMovement(r: MovementDbRow): MovementRow {
  return {
    id: r.id,
    produkId: r.produk_id,
    produkNama: r.produk_nama,
    sku: r.sku,
    satuan: r.satuan,
    jenis: r.jenis,
    qtyDelta: r.qty_delta,
    stokSetelah: r.stok_setelah,
    hargaModalSatuan: r.harga_modal_satuan,
    refType: r.ref_type,
    refId: r.ref_id,
    keterangan: r.keterangan,
    createdAt: iso(r.created_at),
  }
}

/**
 * Opname: one absolute count → one `koreksi` movement, no row when the delta is
 * zero. `Serializable` because an absolute write competes with concurrent
 * deltas; `runBatch` retries once on 40001/40P01 (architecture §4.5).
 */
export async function adjustStock(i: {
  produkId: string
  counted: number
  keterangan: string
}): Promise<{ delta: number }> {
  try {
    const [, , rows] = await runBatch(
      [
        sql`select tp_assert(exists(select 1 from products where id = ${i.produkId} and not arsip),
                             'PRODUK_TIDAK_VALID')`,
        sql`select tp_assert(not exists(select 1 from products where id = ${i.produkId} and is_bundle),
                             'BUNDEL_TIDAK_VALID')`,
        sql`with cur as (select stok as lama from products where id = ${i.produkId} and not arsip and not is_bundle),
                 upd as (update products p set stok = ${i.counted}, updated_at = now()
                           from cur where p.id = ${i.produkId}
                         returning p.stok as baru),
                 mov as (insert into stock_movements
                           (id, produk_id, jenis, qty_delta, stok_setelah, ref_type, ref_id, keterangan)
                         select gen_random_uuid(), ${i.produkId}, 'koreksi',
                                upd.baru - cur.lama, upd.baru, 'opname', ${randomUUID()}, ${i.keterangan}
                           from upd, cur
                          where upd.baru <> cur.lama
                         returning 1)
            select coalesce((select baru - lama from upd, cur), 0)::int as delta`,
      ],
      { isolation: 'Serializable' },
    )
    return { delta: Number((rows[0] as { delta: number }).delta) }
  } catch (e) {
    throw dbError(e)
  }
}

/**
 * One kulakan = n `masuk` movements (shared ref_id) + the products' last cost
 * refreshed + exactly one kas `keluar` computed from the movements themselves
 * (architecture §4.4). A resubmission collides on the kas idempotency key.
 */
export async function createKulakan(
  i: KulakanInput,
): Promise<{ kulakanId: string; total: number }> {
  const ids = i.lines.map((l) => l.produkId)
  if (new Set(ids).size !== ids.length) {
    throw new AppError('VALIDASI', 'Satu produk muncul lebih dari sekali.')
  }
  const kulakanId = randomUUID()
  const kasId = randomUUID()
  const tanggal = businessDate()
  const produkIds = i.lines.map((l) => l.produkId)
  const qtys = i.lines.map((l) => l.qty)
  const hargas = i.lines.map((l) => l.hargaSatuan)
  const n = i.lines.length

  try {
    const [, , , kas] = await runBatch([
      sql`select tp_assert(
            not exists(select 1 from products where id = any(${produkIds}::text[]) and is_bundle),
            'BUNDEL_TIDAK_VALID')`,
      sql`with v as (
            select * from unnest(${produkIds}::text[], ${qtys}::int[], ${hargas}::int[])
              as t(produk_id, qty, harga)
          ), upd as (
            update products p
               set stok = p.stok + v.qty, harga_modal = v.harga, updated_at = now()
              from v
             where p.id = v.produk_id and not p.arsip and not p.is_bundle
             returning p.id, p.stok, v.qty, v.harga
          ), mov as (
            insert into stock_movements
              (id, produk_id, jenis, qty_delta, stok_setelah, harga_modal_satuan,
               ref_type, ref_id, keterangan)
            select gen_random_uuid(), upd.id, 'masuk', upd.qty, upd.stok, upd.harga,
                   'kulakan', ${kulakanId}, ${i.catatan}
              from upd
            returning 1
          )
          select count(*)::int as n, coalesce(sum(upd.qty * upd.harga), 0)::int as total
            from upd`,
      sql`select tp_assert((select count(*) from stock_movements
                            where ref_type = 'kulakan' and ref_id = ${kulakanId}) = ${n},
                           'PRODUK_TIDAK_VALID')`,
      sql`insert into kas_entries
            (id, tanggal, arah, kategori, nominal, ref_type, ref_id, keterangan, idempotency_key)
          select ${kasId}, ${tanggal}::date, 'keluar', 'kulakan',
                 sum(qty_delta * harga_modal_satuan)::int, 'kulakan', ${kulakanId},
                 ${i.catatan}, ${i.idempotencyKey}
            from stock_movements
           where ref_type = 'kulakan' and ref_id = ${kulakanId}
          returning nominal`,
    ])
    const total = Number((kas[0] as { nominal: number }).nominal)
    return { kulakanId, total }
  } catch (e) {
    throw dbError(e)
  }
}

/** Idempotent replay: the kulakan already posted with this key. */
export async function findKulakan(
  idempotencyKey: string,
): Promise<{ kulakanId: string; total: number } | null> {
  const rows = (await sql.query(
    `select ref_id, nominal from kas_entries
      where idempotency_key = $1 and ref_type = 'kulakan'`,
    [idempotencyKey],
  )) as unknown as { ref_id: string; nominal: number }[]
  const r = rows[0]
  return r ? { kulakanId: r.ref_id, total: r.nominal } : null
}

export async function listMovements(
  f: MovementFilter,
): Promise<{ rows: MovementRow[]; total: number }> {
  const where: string[] = ['true']
  const params: unknown[] = []
  if (f.produkId) {
    params.push(f.produkId)
    where.push(`m.produk_id = $${params.length}`)
  }
  if (f.from) {
    params.push(f.from)
    where.push(`(m.created_at at time zone 'Asia/Jakarta')::date >= $${params.length}::date`)
  }
  if (f.to) {
    params.push(f.to)
    where.push(`(m.created_at at time zone 'Asia/Jakarta')::date <= $${params.length}::date`)
  }
  params.push(f.limit, f.offset)
  const rows = (await sql.query(
    `select m.id, m.produk_id, p.nama as produk_nama, p.sku, p.satuan, m.jenis,
            m.qty_delta, m.stok_setelah, m.harga_modal_satuan, m.ref_type, m.ref_id,
            m.keterangan, m.created_at, count(*) over() as total
       from stock_movements m
       join products p on p.id = m.produk_id
      where ${where.join(' and ')}
      order by m.created_at desc, m.id
      limit $${params.length - 1} offset $${params.length}`,
    params,
  )) as unknown as (MovementDbRow & { total: number })[]
  return { rows: rows.map(toMovement), total: rows[0]?.total ?? 0 }
}

export async function listLowStock(limit = 5): Promise<ProductRow[]> {
  const rows = (await sql.query(
    `select p.id, p.sku, p.nama, p.barcode, p.kategori_id, c.nama as kategori_nama, p.satuan,
            p.harga_jual, p.harga_modal, p.stok, p.stok_minimum, p.is_bundle, p.arsip,
            p.created_at, p.updated_at
       from products p left join categories c on c.id = p.kategori_id
      where not p.arsip and not p.is_bundle and p.stok <= p.stok_minimum
      order by (p.stok - p.stok_minimum), p.nama, p.id
      limit $1`,
    [limit],
  )) as unknown as {
    id: string
    sku: string
    nama: string
    barcode: string
    kategori_id: string | null
    kategori_nama: string | null
    satuan: string
    harga_jual: number
    harga_modal: number
    stok: number
    stok_minimum: number
    is_bundle: boolean
    arsip: boolean
    created_at: string | Date
    updated_at: string | Date
  }[]
  return rows.map((r) => ({
    id: r.id,
    sku: r.sku,
    nama: r.nama,
    barcode: r.barcode ?? '',
    kategoriId: r.kategori_id,
    kategoriNama: r.kategori_nama,
    satuan: r.satuan,
    hargaJual: r.harga_jual,
    hargaModal: r.harga_modal,
    stok: r.stok,
    stokMinimum: r.stok_minimum,
    isBundle: false,
    komponen: [],
    arsip: r.arsip,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  }))
}

/** Every product whose cache disagrees with the ledger. Should be empty. */
export async function reconciliation(): Promise<ReconciliationRow[]> {
  const rows = (await sql.query(
    `select produk_id, nama, stok_cache, stok_ledger, selisih
       from v_stok_rekonsiliasi
      where selisih <> 0
      order by abs(selisih) desc, nama`,
  )) as unknown as {
    produk_id: string
    nama: string
    stok_cache: number
    stok_ledger: number
    selisih: number
  }[]
  return rows.map((r) => ({
    produkId: r.produk_id,
    nama: r.nama,
    stokCache: r.stok_cache,
    stokLedger: r.stok_ledger,
    selisih: r.selisih,
  }))
}

/** Stock valuation: `SUM(stok × harga_modal)` / `SUM(stok × harga_jual)`, bigint as string. */
export async function nilaiStok(): Promise<{ modal: string; jual: string }> {
  const rows = (await sql.query(
    `select coalesce(sum(stok * harga_modal), 0)::bigint as modal,
            coalesce(sum(stok * harga_jual), 0)::bigint as jual
       from products where not arsip`,
  )) as unknown as { modal: string; jual: string }[]
  return { modal: String(rows[0]?.modal ?? '0'), jual: String(rows[0]?.jual ?? '0') }
}
