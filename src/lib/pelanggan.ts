// lib/pelanggan â€” the customer directory. A "member" is not a second entity:
// it is a pelanggan, linked to sales through `sales.pelanggan_id`. Nothing here
// reads kasbons; those belong to lib/kasbon.
import { randomUUID } from 'node:crypto'
import { AppError, dbError, runBatch, sql } from './db'

export interface PelangganRow {
  id: string
  nama: string
  telepon: string
  catatan: string
  arsip: boolean
  createdAt: string
}

export interface MemberRow extends PelangganRow {
  /** `SUM(sales.total)` of finished sales, bigint as string. */
  totalBelanja: string
  /** Number of finished sales carrying this pelanggan. */
  kunjungan: number
  /** Last finished sale, ISO â€” `null` when the member never bought anything. */
  terakhir: string | null
}

export interface MemberFilter {
  q?: string
  arsip?: boolean
  limit: number
  offset: number
}

export interface PelangganInput {
  id?: string
  nama: string
  telepon?: string
  catatan?: string
}

interface PelangganDbRow {
  id: string
  nama: string
  telepon: string
  catatan: string
  arsip: boolean
  created_at: string | Date
  total_belanja?: string | number | null
  kunjungan?: number
  terakhir?: string | Date | null
}

const iso = (v: string | Date): string => (v instanceof Date ? v.toISOString() : String(v ?? ''))

function toPelanggan(r: PelangganDbRow): PelangganRow {
  return {
    id: r.id,
    nama: r.nama,
    telepon: r.telepon,
    catatan: r.catatan,
    arsip: r.arsip,
    createdAt: iso(r.created_at),
  }
}

function toMember(r: PelangganDbRow): MemberRow {
  return {
    ...toPelanggan(r),
    totalBelanja: String(r.total_belanja ?? '0'),
    kunjungan: Number(r.kunjungan ?? 0),
    terakhir: r.terakhir ? iso(r.terakhir) : null,
  }
}

/** Purchase history: finished sales only, linked by `sales.pelanggan_id`. */
const STATS_LATERAL = `left join lateral (
    select coalesce(sum(sa.total), 0)::bigint as total_belanja,
           count(*)::int as kunjungan,
           max(sa.created_at) as terakhir
      from sales sa
     where sa.pelanggan_id = p.id and sa.status = 'selesai'
  ) st on true`

/**
 * Directory for pickers. Active rows only unless `arsip: true` is passed.
 * `q` matches nama or telepon.
 */
export async function listPelanggan(
  q?: string | { q?: string; arsip?: boolean },
): Promise<PelangganRow[]> {
  const input = typeof q === 'string' ? { q } : (q ?? {})
  const where: string[] = ['p.arsip = $1']
  const params: unknown[] = [input.arsip ?? false]
  if (input.q?.trim()) {
    params.push(`%${input.q.trim()}%`)
    where.push(`(p.nama ilike $${params.length} or p.telepon ilike $${params.length})`)
  }
  const rows = (await sql.query(
    `select p.id, p.nama, p.telepon, p.catatan, p.arsip, p.created_at
       from pelanggan p
      where ${where.join(' and ')}
      order by p.nama, p.id`,
    params,
  )) as unknown as PelangganDbRow[]
  return rows.map(toPelanggan)
}

/** Register/member picker: active only, 20 by default, ordered by nama. */
export async function searchMembers(q: string, limit = 20): Promise<MemberRow[]> {
  const term = `%${q.trim()}%`
  const rows = (await sql.query(
    `select p.id, p.nama, p.telepon, p.catatan, p.arsip, p.created_at,
            coalesce(st.total_belanja, 0)::bigint as total_belanja,
            coalesce(st.kunjungan, 0)::int as kunjungan,
            st.terakhir
       from pelanggan p
       ${STATS_LATERAL}
      where p.arsip = false and (p.nama ilike $1 or p.telepon ilike $1)
      order by p.nama, p.id
      limit $2`,
    [term, limit],
  )) as unknown as PelangganDbRow[]
  return rows.map(toMember)
}

/** Paged member directory with spend/visit totals. */
export async function listMembers(
  input: MemberFilter,
): Promise<{ rows: MemberRow[]; total: number }> {
  const where: string[] = ['p.arsip = $1']
  const params: unknown[] = [input.arsip ?? false]
  if (input.q?.trim()) {
    params.push(`%${input.q.trim()}%`)
    where.push(`(p.nama ilike $${params.length} or p.telepon ilike $${params.length})`)
  }
  params.push(input.limit, input.offset)
  const rows = (await sql.query(
    `select p.id, p.nama, p.telepon, p.catatan, p.arsip, p.created_at,
            coalesce(st.total_belanja, 0)::bigint as total_belanja,
            coalesce(st.kunjungan, 0)::int as kunjungan,
            st.terakhir,
            count(*) over() as total
       from pelanggan p
       ${STATS_LATERAL}
      where ${where.join(' and ')}
      order by p.nama, p.id
      limit $${params.length - 1} offset $${params.length}`,
    params,
  )) as unknown as (PelangganDbRow & { total: number })[]
  return { rows: rows.map(toMember), total: rows[0]?.total ?? 0 }
}

export async function getMember(id: string): Promise<MemberRow | null> {
  const rows = (await sql.query(
    `select p.id, p.nama, p.telepon, p.catatan, p.arsip, p.created_at,
            coalesce(st.total_belanja, 0)::bigint as total_belanja,
            coalesce(st.kunjungan, 0)::int as kunjungan,
            st.terakhir
       from pelanggan p
       ${STATS_LATERAL}
      where p.id = $1`,
    [id],
  )) as unknown as PelangganDbRow[]
  return rows[0] ? toMember(rows[0]) : null
}

/** Just the aggregate pair, for a member header refresh. */
export async function memberStats(
  id: string,
): Promise<{ totalBelanja: string; kunjungan: number; terakhir: string | null }> {
  const rows = (await sql.query(
    `select coalesce(sum(total), 0)::bigint as total_belanja,
            count(*)::int as kunjungan,
            max(created_at) as terakhir
       from sales
      where pelanggan_id = $1 and status = 'selesai'`,
    [id],
  )) as unknown as { total_belanja: string; kunjungan: number; terakhir: string | Date | null }[]
  const r = rows[0]
  return {
    totalBelanja: String(r?.total_belanja ?? '0'),
    kunjungan: Number(r?.kunjungan ?? 0),
    terakhir: r?.terakhir ? iso(r.terakhir) : null,
  }
}

/** Insert when `id` is absent, update when present. */
export async function savePelanggan(i: PelangganInput): Promise<PelangganRow> {
  if (i.id) return updateCustomer({ id: i.id, nama: i.nama, telepon: i.telepon, catatan: i.catatan })
  try {
    const id = randomUUID()
    const [rows] = await runBatch([
      sql`insert into pelanggan (id, nama, telepon, catatan)
          values (${id}, ${i.nama}, ${i.telepon ?? ''}, ${i.catatan ?? ''})
          returning *`,
    ])
    return readPelanggan((rows[0] as unknown as PelangganDbRow).id)
  } catch (e) {
    throw dbError(e)
  }
}

export async function updateCustomer(i: {
  id: string
  nama: string
  telepon?: string
  catatan?: string
}): Promise<PelangganRow> {
  const [rows] = await runBatch([
    sql`update pelanggan
           set nama = ${i.nama},
               telepon = ${i.telepon ?? ''},
               catatan = ${i.catatan ?? ''}
         where id = ${i.id}
         returning id`,
  ])
  if (rows.length === 0) throw new AppError('VALIDASI', 'Pelanggan tidak ditemukan.')
  return readPelanggan(i.id)
}

export async function setCustomerArchived(id: string, arsip: boolean): Promise<void> {
  const [rows] = await runBatch([
    sql`update pelanggan set arsip = ${arsip} where id = ${id} returning id`,
  ])
  if (rows.length === 0) throw new AppError('VALIDASI', 'Pelanggan tidak ditemukan.')
}

async function readPelanggan(id: string): Promise<PelangganRow> {
  const rows = (await sql.query(
    `select id, nama, telepon, catatan, arsip, created_at from pelanggan where id = $1`,
    [id],
  )) as unknown as PelangganDbRow[]
  if (!rows[0]) throw new AppError('VALIDASI', 'Pelanggan tidak ditemukan.')
  return toPelanggan(rows[0])
}
