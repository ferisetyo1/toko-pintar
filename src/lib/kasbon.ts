// lib/kasbon — debts: manual creation (no cash moves), the payment batch
// (architecture §4.3), write-off (status only, no kas row), the outstanding
// aggregate, the list and the detail read.
//
// Never touches: sales (only lib/sales checkout sets `sale_id`), stock, or the
// kas book's manual entries. A payment posts exactly one kas `masuk` inside its
// own batch, so the drawer and the debt cannot drift.
import { randomUUID } from 'node:crypto'
import { AppError, dbError, readBatch, runBatch, sql } from './db'
import { addDays, businessDate } from './date'

export type KasbonStatus = 'aktif' | 'lunas' | 'dihapuskan' | 'batal'
export type KasbonFilterStatus = KasbonStatus | 'semua'

export interface KasbonRow {
  id: string
  pelangganId: string
  saleId: string | null
  nominalAwal: number
  sisa: number
  status: KasbonStatus
  jatuhTempo: string | null
  keterangan: string
  createdAt: string
}

export interface KasbonListRow {
  id: string
  pelangganId: string
  pelangganNama: string
  telepon: string
  nominalAwal: number
  /** `nominal_awal - sisa`, computed in SQL. */
  dibayar: number
  sisa: number
  /** Days since the kasbon was created (business dates, never negative). */
  umur: number
  jatuhTempo: string | null
  status: KasbonStatus
  lastPaymentTanggal: string | null
  createdAt: string
}

export interface KasbonPaymentRow {
  id: string
  nominal: number
  tanggal: string
  keterangan: string
  kasKategori: string
  createdAt: string
}

export interface KasbonDetail extends KasbonRow {
  pelangganNama: string
  telepon: string
  saleNoStruk: string | null
  /** Business date of `created_at`, `YYYY-MM-DD`. */
  createdTanggal: string
  dibayar: number
  lastPaymentTanggal: string | null
  payments: KasbonPaymentRow[]
}

export interface OutstandingPelanggan {
  pelangganId: string
  nama: string
  telepon: string
  /** `SUM(sisa)` of active kasbons, bigint as string. */
  totalSisa: string
  kasbonCount: number
  /** Active kasbons due within the next 7 business days. */
  jatuhTempoMingguIni: number
}

export interface KasbonFilter {
  status?: KasbonFilterStatus
  q?: string
  pelangganId?: string
  limit: number
  offset: number
}

export interface PayKasbonResult {
  kasbon: KasbonRow
  payment: KasbonPaymentRow
}

const iso = (v: string | Date): string => (v instanceof Date ? v.toISOString() : String(v ?? ''))

const dateOnly = (v: string | Date | null): string | null => {
  if (v === null || v === undefined) return null
  return (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10)
}

interface KasbonDbRow {
  id: string
  pelanggan_id: string
  sale_id: string | null
  nominal_awal: number
  sisa: number
  status: KasbonStatus
  jatuh_tempo: string | Date | null
  keterangan: string
  created_at: string | Date
}

function toKasbon(r: KasbonDbRow): KasbonRow {
  return {
    id: r.id,
    pelangganId: r.pelanggan_id,
    saleId: r.sale_id,
    nominalAwal: r.nominal_awal,
    sisa: r.sisa,
    status: r.status,
    jatuhTempo: dateOnly(r.jatuh_tempo),
    keterangan: r.keterangan,
    createdAt: iso(r.created_at),
  }
}

interface ListDbRow {
  id: string
  pelanggan_id: string
  pelanggan_nama: string
  telepon: string
  nominal_awal: number
  dibayar: number
  sisa: number
  umur: number
  jatuh_tempo: string | null
  status: KasbonStatus
  last_payment: string | null
  created_at: string | Date
  total: number
}

/** Oldest first: the age of the debt is the collection nudge (design §6.13). */
export async function listKasbon(f: KasbonFilter): Promise<{ rows: KasbonListRow[]; total: number }> {
  const where: string[] = ['true']
  const params: unknown[] = []

  if (f.status && f.status !== 'semua') {
    params.push(f.status)
    where.push(`k.status = $${params.length}::text`)
  }
  if (f.pelangganId) {
    params.push(f.pelangganId)
    where.push(`k.pelanggan_id = $${params.length}::text`)
  }
  if (f.q?.trim()) {
    params.push(`%${f.q.trim()}%`)
    where.push(`(p.nama ilike $${params.length} or p.telepon ilike $${params.length})`)
  }
  params.push(f.limit, f.offset)

  const rows = (await sql.query(
    `select k.id, k.pelanggan_id, p.nama as pelanggan_nama, p.telepon,
            k.nominal_awal, (k.nominal_awal - k.sisa)::int as dibayar, k.sisa,
            greatest(((now() at time zone 'Asia/Jakarta')::date
                      - (k.created_at at time zone 'Asia/Jakarta')::date), 0)::int as umur,
            k.jatuh_tempo::text as jatuh_tempo, k.status,
            (select max(kp.tanggal)::text from kasbon_payments kp where kp.kasbon_id = k.id) as last_payment,
            k.created_at, count(*) over()::int as total
       from kasbons k
       join pelanggan p on p.id = k.pelanggan_id
      where ${where.join(' and ')}
      order by k.created_at asc, k.id
      limit $${params.length - 1} offset $${params.length}`,
    params,
  )) as unknown as ListDbRow[]

  return {
    rows: rows.map((r) => ({
      id: r.id,
      pelangganId: r.pelanggan_id,
      pelangganNama: r.pelanggan_nama,
      telepon: r.telepon,
      nominalAwal: r.nominal_awal,
      dibayar: r.dibayar,
      sisa: r.sisa,
      umur: r.umur,
      jatuhTempo: r.jatuh_tempo,
      status: r.status,
      lastPaymentTanggal: r.last_payment,
      createdAt: iso(r.created_at),
    })),
    total: Number(rows[0]?.total ?? 0),
  }
}

interface DetailDbRow extends KasbonDbRow {
  pelanggan_nama: string
  telepon: string
  sale_no_struk: string | null
  created_tanggal: string
  last_payment: string | null
}

interface PaymentDbRow {
  id: string
  nominal: number
  tanggal: string
  keterangan: string
  kas_kategori: string
  created_at: string | Date
}

function toPayment(r: PaymentDbRow): KasbonPaymentRow {
  return {
    id: r.id,
    nominal: r.nominal,
    tanggal: dateOnly(r.tanggal) ?? '',
    keterangan: r.keterangan,
    kasKategori: r.kas_kategori,
    createdAt: iso(r.created_at),
  }
}

/** Kasbon + history in one snapshot; null when the id does not exist. */
export async function getKasbon(id: string): Promise<KasbonDetail | null> {
  const [headRows, payRows] = await readBatch([
    sql`select k.id, k.pelanggan_id, k.sale_id, k.nominal_awal, k.sisa, k.status,
               k.jatuh_tempo::text as jatuh_tempo, k.keterangan, k.created_at,
               p.nama as pelanggan_nama, p.telepon,
               s.no_struk as sale_no_struk,
               (k.created_at at time zone 'Asia/Jakarta')::date::text as created_tanggal,
               (select max(kp.tanggal)::text from kasbon_payments kp where kp.kasbon_id = k.id) as last_payment
          from kasbons k
          join pelanggan p on p.id = k.pelanggan_id
          left join sales s on s.id = k.sale_id
         where k.id = ${id}`,
    sql`select kp.id, kp.nominal, kp.tanggal::text as tanggal, kp.keterangan, kp.created_at,
               ke.kategori as kas_kategori
          from kasbon_payments kp
          join kas_entries ke on ke.id = kp.kas_entry_id
         where kp.kasbon_id = ${id}
         order by kp.tanggal desc, kp.created_at desc`,
  ])

  const head = (headRows as unknown as DetailDbRow[])[0]
  if (!head) return null
  return {
    ...toKasbon(head),
    pelangganNama: head.pelanggan_nama,
    telepon: head.telepon,
    saleNoStruk: head.sale_no_struk,
    createdTanggal: head.created_tanggal,
    dibayar: head.nominal_awal - head.sisa,
    lastPaymentTanggal: head.last_payment,
    payments: (payRows as unknown as PaymentDbRow[]).map(toPayment),
  }
}

/**
 * Per-pelanggan active totals. Serves the summary cards (sum the rows) and the
 * Pelanggan tab, so the header total and the dashboard read the same shape.
 */
export async function outstandingByPelanggan(): Promise<OutstandingPelanggan[]> {
  const hariIni = businessDate()
  const mingguDepan = addDays(hariIni, 7)
  const rows = (await sql.query(
    `select p.id as pelanggan_id, p.nama, p.telepon,
            coalesce(sum(k.sisa), 0)::bigint as total_sisa,
            count(*)::int as kasbon_count,
            (count(*) filter (where k.jatuh_tempo between $1::date and $2::date))::int as jatuh_tempo_count
       from kasbons k
       join pelanggan p on p.id = k.pelanggan_id
      where k.status = 'aktif'
      group by p.id, p.nama, p.telepon
      order by total_sisa desc, p.nama`,
    [hariIni, mingguDepan],
  )) as unknown as {
    pelanggan_id: string
    nama: string
    telepon: string
    total_sisa: string
    kasbon_count: number
    jatuh_tempo_count: number
  }[]

  return rows.map((r) => ({
    pelangganId: r.pelanggan_id,
    nama: r.nama,
    telepon: r.telepon,
    totalSisa: String(r.total_sisa ?? '0'),
    kasbonCount: Number(r.kasbon_count),
    jatuhTempoMingguIni: Number(r.jatuh_tempo_count),
  }))
}

/** Manual debt: one row, no kas entry, no `sale_id` — no money moved. */
export async function createKasbon(i: {
  pelangganId: string
  nominal: number
  keterangan?: string
  jatuhTempo?: string
}): Promise<KasbonRow> {
  const id = randomUUID()
  try {
    const [rows] = await runBatch([
      sql`insert into kasbons (id, pelanggan_id, nominal_awal, sisa, status, jatuh_tempo, keterangan)
          values (${id}, ${i.pelangganId}, ${i.nominal}, ${i.nominal}, 'aktif',
                  ${i.jatuhTempo ?? null}::date, ${i.keterangan ?? ''})
          returning *`,
    ])
    return toKasbon(rows[0] as unknown as KasbonDbRow)
  } catch (e) {
    throw dbError(e)
  }
}

/**
 * §4.3 — four statements, one round trip:
 * S1 reject a closed business date; S2 guarded decrement that flips to `lunas`
 * at zero and raises SISA_KURANG when nothing matched; S3 the kas `masuk`;
 * S4 the payment row (its unique key is the replay protection).
 */
export async function payKasbon(i: {
  id: string
  nominal: number
  keterangan?: string
  idempotencyKey: string
}): Promise<PayKasbonResult> {
  const tanggal = businessDate()
  const paymentId = randomUUID()
  const kasId = randomUUID()

  try {
    const [, updRows] = await runBatch([
      sql`select tp_assert(not exists(select 1 from kas_closures where tanggal = ${tanggal}::date),
                            'SUDAH_DITUTUP')`,
      sql`with upd as (
            update kasbons
               set sisa = sisa - ${i.nominal},
                   status = case when sisa - ${i.nominal} = 0 then 'lunas' else 'aktif' end
             where id = ${i.id} and status = 'aktif' and sisa >= ${i.nominal}
            returning *
          ), chk as (
            select count(*)::int as n from upd
          )
          select tp_assert(chk.n = 1, 'SISA_KURANG') as ok,
                 (select row_to_json(upd) from upd) as kasbon
            from chk`,
      sql`insert into kas_entries
            (id, tanggal, arah, kategori, nominal, ref_type, ref_id, keterangan)
          select ${kasId}, ${tanggal}::date, 'masuk', 'kasbon_pelunasan', ${i.nominal},
                 'kasbon_pelunasan', k.id, 'Pelunasan kasbon ' || p.nama
            from kasbons k
            join pelanggan p on p.id = k.pelanggan_id
           where k.id = ${i.id}`,
      sql`insert into kasbon_payments
            (id, kasbon_id, nominal, tanggal, kas_entry_id, keterangan, idempotency_key)
          values (${paymentId}, ${i.id}, ${i.nominal}, ${tanggal}::date, ${kasId},
                  ${i.keterangan ?? ''}, ${i.idempotencyKey})`,
    ])

    const updated = (updRows as unknown as { kasbon: KasbonDbRow | null }[])[0]?.kasbon
    if (!updated) throw new AppError('SISA_KURANG')
    return {
      kasbon: toKasbon(updated),
      payment: {
        id: paymentId,
        nominal: i.nominal,
        tanggal,
        keterangan: i.keterangan ?? '',
        kasKategori: 'kasbon_pelunasan',
        createdAt: tanggal,
      },
    }
  } catch (e) {
    throw dbError(e)
  }
}

/** Idempotent replay read: the payment already committed with this key. */
export async function findPayment(idempotencyKey: string): Promise<PayKasbonResult | null> {
  const rows = (await sql.query(
    `select kp.id, kp.nominal, kp.tanggal::text as tanggal, kp.keterangan, kp.created_at,
            ke.kategori as kas_kategori,
            k.id as kasbon_id, k.pelanggan_id, k.sale_id, k.nominal_awal, k.sisa, k.status,
            k.jatuh_tempo::text as jatuh_tempo, k.keterangan as kasbon_keterangan,
            k.created_at as kasbon_created_at
       from kasbon_payments kp
       join kas_entries ke on ke.id = kp.kas_entry_id
       join kasbons k on k.id = kp.kasbon_id
      where kp.idempotency_key = $1`,
    [idempotencyKey],
  )) as unknown as (PaymentDbRow & {
    kasbon_id: string
    pelanggan_id: string
    sale_id: string | null
    nominal_awal: number
    sisa: number
    status: KasbonStatus
    jatuh_tempo: string | null
    kasbon_keterangan: string
    kasbon_created_at: string | Date
  })[]

  const r = rows[0]
  if (!r) return null
  return {
    kasbon: {
      id: r.kasbon_id,
      pelangganId: r.pelanggan_id,
      saleId: r.sale_id,
      nominalAwal: r.nominal_awal,
      sisa: r.sisa,
      status: r.status,
      jatuhTempo: r.jatuh_tempo,
      keterangan: r.kasbon_keterangan,
      createdAt: iso(r.kasbon_created_at),
    },
    payment: toPayment(r),
  }
}

/**
 * Uncollectible debt: status only + the reason appended to `keterangan`.
 * No kas row (no money moved — story 83 / architecture §9.1).
 */
export async function writeOffKasbon(i: { id: string; alasan: string }): Promise<KasbonRow> {
  try {
    const [rows] = await runBatch([
      sql`update kasbons
             set status = 'dihapuskan',
                 keterangan = case when keterangan = ''
                                   then ${i.alasan}
                                   else keterangan || ' · ' || ${i.alasan} end
           where id = ${i.id} and status = 'aktif'
           returning *`,
    ])
    const row = rows[0] as unknown as KasbonDbRow | undefined
    if (!row) throw new AppError('VALIDASI', 'Kasbon tidak ditemukan atau sudah tidak aktif.')
    return toKasbon(row)
  } catch (e) {
    throw dbError(e)
  }
}
