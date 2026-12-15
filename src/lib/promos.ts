// lib/promos — promo CRUD + the "active today" read for the register.
// Server-only. Validation lives here (and DB constraints back it up).
import { randomUUID } from 'node:crypto'
import { businessDate } from './date'
import { AppError, dbError, runBatch, sql } from './db'
import type { Promo, PromoAktif, PromoTipe } from './promo'

export interface PromoInput {
  id?: string
  nama: string
  tipe: PromoTipe
  nilai: number
  minimalBelanja: number
  khususMember: boolean
  mulai: string
  selesai: string
  aktif: boolean
}

interface PromoDbRow {
  id: string
  nama: string
  tipe: string
  nilai: number
  minimal_belanja: number
  khusus_member: boolean
  mulai: string | Date
  selesai: string | Date
  aktif: boolean
}

const tanggal = (v: string | Date): string =>
  v instanceof Date ? businessDate(v) : String(v ?? '').slice(0, 10)

function toPromo(r: PromoDbRow): Promo {
  return {
    id: r.id,
    nama: r.nama,
    tipe: r.tipe === 'persen' ? 'persen' : 'nominal',
    nilai: r.nilai,
    minimalBelanja: r.minimal_belanja,
    khususMember: r.khusus_member,
    mulai: tanggal(r.mulai),
    selesai: tanggal(r.selesai),
    aktif: r.aktif,
  }
}

function validate(i: PromoInput): { nama: string; mulai: string; selesai: string } {
  const nama = i.nama.trim()
  if (nama.length < 1 || nama.length > 60) throw new AppError('PROMO_TIDAK_VALID')
  if (i.tipe !== 'persen' && i.tipe !== 'nominal') throw new AppError('PROMO_TIDAK_VALID')
  if (!Number.isInteger(i.nilai) || i.nilai <= 0) throw new AppError('PROMO_TIDAK_VALID')
  if (i.tipe === 'persen' && i.nilai > 100) throw new AppError('PROMO_TIDAK_VALID')
  if (!Number.isInteger(i.minimalBelanja) || i.minimalBelanja < 0) throw new AppError('PROMO_TIDAK_VALID')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.mulai) || !/^\d{4}-\d{2}-\d{2}$/.test(i.selesai)) {
    throw new AppError('PROMO_TIDAK_VALID')
  }
  if (i.selesai < i.mulai) throw new AppError('PROMO_TIDAK_VALID')
  return { nama, mulai: i.mulai, selesai: i.selesai }
}

export async function listPromos(): Promise<Promo[]> {
  const rows = (await sql.query(
    `select id, nama, tipe, nilai, minimal_belanja, khusus_member, mulai, selesai, aktif
       from promos
      order by aktif desc, selesai desc, nama, id`,
  )) as unknown as PromoDbRow[]
  return rows.map(toPromo)
}

export async function getPromo(id: string): Promise<Promo | null> {
  const rows = (await sql.query(
    `select id, nama, tipe, nilai, minimal_belanja, khusus_member, mulai, selesai, aktif
       from promos where id = $1`,
    [id],
  )) as unknown as PromoDbRow[]
  return rows[0] ? toPromo(rows[0]) : null
}

/** Active promos whose date window covers the shop's business date today. */
export async function listPromoAktif(tanggalToko: string): Promise<PromoAktif[]> {
  const rows = (await sql.query(
    `select id, nama, tipe, nilai, minimal_belanja, khusus_member
       from promos
      where aktif and $1::date between mulai and selesai
      order by nama, id`,
    [tanggalToko],
  )) as unknown as PromoDbRow[]
  return rows.map((r) => {
    const p = toPromo({ ...r, mulai: '', selesai: '', aktif: true })
    return {
      id: p.id,
      nama: p.nama,
      tipe: p.tipe,
      nilai: p.nilai,
      minimalBelanja: p.minimalBelanja,
      khususMember: p.khususMember,
    }
  })
}

export async function savePromo(i: PromoInput): Promise<Promo> {
  const { nama, mulai, selesai } = validate(i)
  try {
    if (!i.id) {
      const id = randomUUID()
      const [rows] = await runBatch([
        sql`insert into promos (id, nama, tipe, nilai, minimal_belanja, khusus_member, mulai, selesai, aktif)
            values (${id}, ${nama}, ${i.tipe}, ${i.nilai}, ${i.minimalBelanja},
                    ${i.khususMember}, ${mulai}::date, ${selesai}::date, ${i.aktif})
            returning id`,
      ])
      return readPromo(rows[0].id as string)
    }
    const [rows] = await runBatch([
      sql`update promos
             set nama = ${nama}, tipe = ${i.tipe}, nilai = ${i.nilai},
                 minimal_belanja = ${i.minimalBelanja}, khusus_member = ${i.khususMember},
                 mulai = ${mulai}::date, selesai = ${selesai}::date, aktif = ${i.aktif},
                 updated_at = now()
           where id = ${i.id}
           returning id`,
    ])
    if (rows.length === 0) throw new AppError('PROMO_TIDAK_VALID')
    return readPromo(i.id)
  } catch (e) {
    throw dbError(e)
  }
}

export async function setPromoAktif(id: string, aktif: boolean): Promise<void> {
  try {
    const [rows] = await runBatch([
      sql`update promos set aktif = ${aktif}, updated_at = now()
           where id = ${id} and aktif <> ${aktif}
           returning id`,
    ])
    if (rows.length === 0) throw new AppError('PROMO_TIDAK_VALID')
  } catch (e) {
    throw dbError(e)
  }
}

async function readPromo(id: string): Promise<Promo> {
  const p = await getPromo(id)
  if (!p) throw new AppError('PROMO_TIDAK_VALID')
  return p
}
