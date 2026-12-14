// lib/kas — the cash drawer book (architecture §9.1).
//
// `kas_entries` records physical cash only. The balance is always derived,
// never stored, and the one expression every screen shares (story 74) is:
//
//   sum(case arah when 'masuk' then nominal else -nominal end)
//
// `/`, `/kas` and `/laporan` must agree. If this expression changes here, the
// other two screens must change in the same commit.
//
// Owns: manual entries, the running balance (window function), the daily close.
// Never touches: entries caused by sales, voids, kulakan or kasbon payments —
// those modules write their own rows inside their own batches.
import { randomUUID } from 'node:crypto'
import { dbError, readBatch, runBatch, sql } from './db'
import { businessDate } from './date'

export type KasArah = 'masuk' | 'keluar'
export type KasRefType = 'penjualan' | 'kulakan' | 'kasbon_pelunasan' | 'void' | 'manual'

/** Fixed category set for manual entries (design §6.12, amended 2026-12-14). */
export const KATEGORI_MASUK = ['penjualan', 'kasbon', 'modal', 'lainnya'] as const
export const KATEGORI_KELUAR = [
  'penjualan',
  'kulakan',
  'operasional',
  'prive',
  'kasbon',
  'lainnya',
] as const

export interface KasRow {
  id: string
  tanggal: string
  createdAt: string
  arah: KasArah
  kategori: string
  nominal: number
  refType: KasRefType
  refId: string | null
  keterangan: string
  /** Balance after this row, including everything before the window (bigint string). */
  saldo: string
}

export interface KasFilter {
  from: string
  to: string
  arah?: KasArah
  kategori?: string
  q?: string
  limit: number
  offset: number
}

export interface KasList {
  rows: KasRow[]
  total: number
}

export interface KasClosure {
  id: string
  tanggal: string
  saldoTercatat: string
  saldoFisik: string
  selisih: string
  catatan: string
  createdAt: string
}

export interface KasSummary {
  masuk: string
  keluar: string
  net: string
  saldoAwal: string
  saldoAkhir: string
}

interface KasDbRow {
  id: string
  tanggal: string | Date
  created_at: string | Date
  arah: KasArah
  kategori: string
  nominal: number
  ref_type: KasRefType
  ref_id: string | null
  keterangan: string
  saldo: string | number
}

interface ClosureDbRow {
  id: string
  tanggal: string | Date
  saldo_tercatat: string | number
  saldo_fisik: string | number
  selisih: string | number
  catatan: string
  created_at: string | Date
}

const iso = (v: string | Date): string => (v instanceof Date ? v.toISOString() : String(v ?? ''))
const tanggalOf = (v: string | Date): string =>
  v instanceof Date ? iso(v).slice(0, 10) : String(v ?? '').slice(0, 10)
const big = (v: string | number | null | undefined): string => String(v ?? '0')

function toKasRow(r: KasDbRow): KasRow {
  return {
    id: r.id,
    tanggal: tanggalOf(r.tanggal),
    createdAt: iso(r.created_at),
    arah: r.arah,
    kategori: r.kategori,
    nominal: Number(r.nominal),
    refType: r.ref_type,
    refId: r.ref_id,
    keterangan: r.keterangan,
    saldo: big(r.saldo),
  }
}

function toClosure(r: ClosureDbRow): KasClosure {
  return {
    id: r.id,
    tanggal: tanggalOf(r.tanggal),
    saldoTercatat: big(r.saldo_tercatat),
    saldoFisik: big(r.saldo_fisik),
    selisih: big(r.selisih),
    catatan: r.catatan,
    createdAt: iso(r.created_at),
  }
}

/**
 * One page of the book, newest first, with the running balance attached by SQL.
 *
 * The balance is seeded with everything strictly before `from` and then summed
 * over the whole window in `(created_at, id)` order; the outer query filters
 * and pages. A `arah`/`kategori`/text filter therefore never restarts the
 * balance at the first visible row (acceptance 6).
 */
function listStatement(f: KasFilter) {
  const where: string[] = []
  const params: unknown[] = [f.from, f.to, f.limit, f.offset]
  if (f.arah) {
    params.push(f.arah)
    where.push(`arah = $${params.length}`)
  }
  if (f.kategori) {
    params.push(f.kategori)
    where.push(`kategori = $${params.length}`)
  }
  const q = f.q?.trim()
  if (q) {
    params.push(`%${q}%`)
    const n = params.length
    where.push(`(keterangan ilike $${n} or kategori ilike $${n} or ref_type ilike $${n})`)
  }
  const filter = where.length > 0 ? `where ${where.join(' and ')}` : ''

  return sql.query(
    `with awal as (
       select coalesce(sum(case when arah = 'masuk' then nominal else -nominal end), 0)::bigint as saldo
         from kas_entries
        where tanggal < $1::date
     ), base as (
       select e.id, e.tanggal, e.created_at, e.arah, e.kategori, e.nominal,
              e.ref_type, e.ref_id, e.keterangan,
              (a.saldo + sum(case when e.arah = 'masuk' then e.nominal else -e.nominal end)
                 over (order by e.created_at, e.id))::bigint as saldo
         from kas_entries e
         cross join awal a
        where e.tanggal between $1::date and $2::date
     ), filt as (
       select * from base ${filter}
     )
     select f.id, f.tanggal, f.created_at, f.arah, f.kategori, f.nominal,
            f.ref_type, f.ref_id, f.keterangan, f.saldo,
            count(*) over()::int as total
       from filt f
      order by f.created_at desc, f.id desc
      limit $3 offset $4`,
    params,
  )
}

function mapList(rows: unknown): KasList {
  const list = rows as unknown as (KasDbRow & { total: number })[]
  return {
    rows: list.map(toKasRow),
    total: Number(list[0]?.total ?? 0),
  }
}

/** Paged rows + total, running balance included. */
export async function listKasEntries(f: KasFilter): Promise<KasList> {
  const [rows] = await readBatch([listStatement(f)])
  return mapList(rows)
}

/**
 * The drawer: `SUM(kas_entries)` over all time, exactly as architecture §9.1
 * defines it. Method splits belong to `/laporan`, never here.
 */
export async function kasBalance(): Promise<string> {
  const rows = (await sql`select coalesce(sum(case when arah = 'masuk' then nominal else -nominal end), 0)::bigint as saldo
                            from kas_entries`) as unknown as { saldo: string }[]
  return big(rows[0]?.saldo)
}

/** Range totals plus the balance carried in and the balance at `to`. */
export async function summary(from: string, to: string): Promise<KasSummary> {
  const rows = (await sql.query(
    `select coalesce(sum(case when arah = 'masuk' then nominal end), 0)::bigint as masuk,
            coalesce(sum(case when arah = 'keluar' then nominal end), 0)::bigint as keluar,
            coalesce(sum(case when arah = 'masuk' then nominal else -nominal end), 0)::bigint as net,
            coalesce((select sum(case when arah = 'masuk' then nominal else -nominal end)
                        from kas_entries where tanggal < $1::date), 0)::bigint as saldo_awal
       from kas_entries
      where tanggal between $1::date and $2::date`,
    [from, to],
  )) as unknown as { masuk: string; keluar: string; net: string; saldo_awal: string }[]
  const r = rows[0]
  const saldoAwal = big(r?.saldo_awal)
  const net = big(r?.net)
  return {
    masuk: big(r?.masuk),
    keluar: big(r?.keluar),
    net,
    saldoAwal,
    saldoAkhir: String(BigInt(saldoAwal) + BigInt(net)),
  }
}

export async function getClosure(tanggal: string): Promise<KasClosure | null> {
  const rows = (await sql.query(
    `select id, tanggal, saldo_tercatat, saldo_fisik, selisih, catatan, created_at
       from kas_closures where tanggal = $1::date`,
    [tanggal],
  )) as unknown as ClosureDbRow[]
  return rows[0] ? toClosure(rows[0]) : null
}

/** Newest first; the aside shows the last 7. */
export async function listClosures(limit = 7): Promise<KasClosure[]> {
  const rows = (await sql.query(
    `select id, tanggal, saldo_tercatat, saldo_fisik, selisih, catatan, created_at
       from kas_closures
      order by tanggal desc
      limit $1`,
    [limit],
  )) as unknown as ClosureDbRow[]
  return rows.map(toClosure)
}

/**
 * One close per date, enforced by `kas_closures_tanggal_key` (architecture
 * §4.6). `saldo_tercatat` is the drawer at or before that date and `selisih` is
 * computed in SQL so the stored equation cannot drift from the check constraint.
 */
export async function closeKas(i: {
  tanggal: string
  dihitung: number
  catatan?: string
}): Promise<KasClosure> {
  const catatan = i.catatan ?? ''
  try {
    const [, rows] = await runBatch([
      // A difference needs an explanation; evaluated against the same snapshot
      // as the insert, so no read-then-write window exists.
      sql`select tp_assert(
            coalesce((select sum(case when arah = 'masuk' then nominal else -nominal end)
                        from kas_entries where tanggal <= ${i.tanggal}::date), 0) = ${i.dihitung}::bigint
            or length(trim(${catatan})) >= 8,
            'VALIDASI')`,
      sql`insert into kas_closures (id, tanggal, saldo_tercatat, saldo_fisik, selisih, catatan)
          select ${randomUUID()}, ${i.tanggal}::date, b.saldo, ${i.dihitung}::bigint,
                 ${i.dihitung}::bigint - b.saldo, ${catatan}
            from (select coalesce(sum(case when arah = 'masuk' then nominal else -nominal end), 0)::bigint as saldo
                    from kas_entries
                   where tanggal <= ${i.tanggal}::date) b
          returning *`,
    ])
    return toClosure(rows[0] as unknown as ClosureDbRow)
  } catch (e) {
    throw dbError(e)
  }
}

/**
 * One manual entry on `businessDate()`. Append-only: there is no update or
 * delete path anywhere (story 70). A closed day rejects the insert.
 */
export async function addKasEntry(i: {
  arah: KasArah
  kategori: string
  nominal: number
  keterangan: string
  idempotencyKey: string
}): Promise<KasRow> {
  const tanggal = businessDate()
  try {
    const [, rows] = await runBatch([
      sql`select tp_assert(
            not exists(select 1 from kas_closures where tanggal = ${tanggal}::date),
            'SUDAH_DITUTUP')`,
      sql`insert into kas_entries
            (id, tanggal, arah, kategori, nominal, ref_type, keterangan, idempotency_key)
          values (${randomUUID()}, ${tanggal}::date, ${i.arah}, ${i.kategori},
                  ${i.nominal}, 'manual', ${i.keterangan}, ${i.idempotencyKey})
          returning *`,
    ])
    return toKasRow(rows[0] as unknown as KasDbRow)
  } catch (e) {
    throw dbError(e)
  }
}

/** Idempotent replay: the manual entry already posted with this key. */
export async function findKasEntry(idempotencyKey: string): Promise<KasRow | null> {
  const rows = (await sql.query(
    `select id, tanggal, created_at, arah, kategori, nominal, ref_type, ref_id, keterangan,
            0::bigint as saldo
       from kas_entries where idempotency_key = $1`,
    [idempotencyKey],
  )) as unknown as KasDbRow[]
  return rows[0] ? toKasRow(rows[0]) : null
}

export interface KasOverview extends KasList {
  /** Drawer across all time — the aside figure and the close form's `tercatat`. */
  saldo: string
  masuk: string
  keluar: string
  saldoAkhir: string
  closure: KasClosure | null
  closures: KasClosure[]
  kategoriTersedia: string[]
}

/**
 * Everything `/kas` renders in one read snapshot: the page, the drawer, the
 * range totals, today's closure, the last 7 closes and the categories present
 * in the data (so seeded `kulakan`/`penjualan`/`void` rows stay filterable).
 */
export async function kasOverview(f: KasFilter, tanggal: string): Promise<KasOverview> {
  const meta = sql.query(
    `select
       (select coalesce(sum(case when arah = 'masuk' then nominal else -nominal end), 0)::bigint
          from kas_entries) as saldo,
       (select coalesce(sum(case when arah = 'masuk' then nominal else -nominal end), 0)::bigint
          from kas_entries where tanggal <= $2::date) as saldo_akhir,
       (select coalesce(sum(nominal), 0)::bigint from kas_entries
         where tanggal between $1::date and $2::date and arah = 'masuk') as masuk,
       (select coalesce(sum(nominal), 0)::bigint from kas_entries
         where tanggal between $1::date and $2::date and arah = 'keluar') as keluar,
       (select coalesce(json_agg(k order by k), '[]'::json)
          from (select distinct kategori as k from kas_entries) c) as kategori,
       (select coalesce(json_agg(row_to_json(c) order by c.tanggal desc), '[]'::json)
          from (select id, tanggal::text as tanggal,
                       saldo_tercatat::text as saldo_tercatat,
                       saldo_fisik::text as saldo_fisik,
                       selisih::text as selisih,
                       catatan, created_at
                  from kas_closures
                 order by tanggal desc
                 limit 7) c) as closures`,
    [f.from, f.to],
  )
  const closure = sql.query(
    `select id, tanggal, saldo_tercatat, saldo_fisik, selisih, catatan, created_at
       from kas_closures where tanggal = $1::date`,
    [tanggal],
  )

  const [entryRows, metaRows, closureRows] = await readBatch([
    listStatement(f),
    meta,
    closure,
  ])
  const list = mapList(entryRows)
  const m = (metaRows as unknown as {
    saldo: string
    saldo_akhir: string
    masuk: string
    keluar: string
    kategori: string[]
    closures: ClosureDbRow[]
  }[])[0]

  return {
    ...list,
    saldo: big(m?.saldo),
    masuk: big(m?.masuk),
    keluar: big(m?.keluar),
    saldoAkhir: big(m?.saldo_akhir),
    closure: (closureRows as unknown as ClosureDbRow[])[0]
      ? toClosure((closureRows as unknown as ClosureDbRow[])[0])
      : null,
    closures: (m?.closures ?? []).map(toClosure),
    kategoriTersedia: m?.kategori ?? [],
  }
}
