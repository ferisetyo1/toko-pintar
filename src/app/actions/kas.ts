'use server'

// Kas actions: manual entries and the daily close. Thin by construction —
// parse, authorize, call one module function, revalidate (architecture §3).
import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { dbError } from '@/lib/db'
import { businessDate } from '@/lib/date'
import {
  KATEGORI_KELUAR,
  KATEGORI_MASUK,
  addKasEntry as addEntry,
  closeKas as close,
  findKasEntry,
  type KasClosure,
  type KasRow,
} from '@/lib/kas'
import { RUPIAH_MAKS, parseRupiah } from '@/lib/money'
import { fieldsOf, int, oneOf, text, tanggal, uuid, type ActionResult, type Parsed } from '@/lib/validate'

export type { ActionResult } from '@/lib/validate'

const fail = (e: unknown): ActionResult<never> => {
  const err = dbError(e)
  return { ok: false, error: err.message, code: err.code, fieldErrors: err.fields }
}

/** Rupiah text field → a validated integer, without a second parser. */
function rupiah(v: unknown, field: string, min: number): Parsed<number> {
  const parsed = parseRupiah(v)
  if (parsed === null) return { ok: false, fields: { [field]: 'Nominal tidak valid.' } }
  return int(parsed, { field, min, max: RUPIAH_MAKS })
}

/**
 * One manual entry on today's business date. The idempotency key is generated
 * once by the modal and reused on every retry, so a resubmit returns the
 * committed row instead of posting twice.
 */
export async function addKasEntry(input: {
  arah: string
  kategori: string
  nominal: number | string
  keterangan: string
  idempotencyKey: string
}): Promise<ActionResult<KasRow>> {
  const guard = await requireRole('pemilik', 'admin')
  if (!guard.ok) return guard

  const arah = oneOf(input?.arah, ['masuk', 'keluar'] as const, 'arah')
  const allowed: readonly string[] = arah.ok && arah.value === 'keluar' ? KATEGORI_KELUAR : KATEGORI_MASUK
  const kategori = oneOf(input?.kategori, allowed, 'kategori')
  const nominal = rupiah(input?.nominal, 'nominal', 1)
  const keterangan = text(input?.keterangan, { field: 'keterangan', max: 200 })
  const key = uuid(input?.idempotencyKey, 'idempotencyKey')

  const fields = fieldsOf(arah, kategori, nominal, keterangan, key)
  if (Object.keys(fields).length > 0) {
    return { ok: false, error: 'Periksa isian kas.', code: 'VALIDASI', fieldErrors: fields }
  }
  if (!arah.ok || !kategori.ok || !nominal.ok || !keterangan.ok || !key.ok) {
    return { ok: false, error: 'Periksa isian kas.', code: 'VALIDASI' }
  }

  try {
    const row = await addEntry({
      arah: arah.value,
      kategori: kategori.value,
      nominal: nominal.value,
      keterangan: keterangan.value,
      idempotencyKey: key.value,
    })
    revalidatePath('/kas')
    revalidatePath('/')
    return { ok: true, data: row }
  } catch (e) {
    // A replayed submission is not an error: return the row it already posted.
    const replay = await findKasEntry(key.value).catch(() => null)
    if (replay) return { ok: true, data: replay }
    return fail(e)
  }
}

/**
 * Close the book for one date. The date defaults to today server-side; a client
 * value is only accepted as a shape, never trusted as "the open day".
 */
export async function closeKas(input: {
  tanggal?: string
  dihitung: number | string
  catatan?: string
}): Promise<ActionResult<KasClosure>> {
  const guard = await requireRole('pemilik', 'admin')
  if (!guard.ok) return guard

  const day: Parsed<string> = input?.tanggal ? tanggal(input.tanggal, 'tanggal') : { ok: true, value: businessDate() }
  const dihitung = rupiah(input?.dihitung, 'dihitung', 0)
  const catatan = text(input?.catatan ?? '', { field: 'catatan', max: 200, min: 0 })

  const fields = fieldsOf(day, dihitung, catatan)
  if (Object.keys(fields).length > 0) {
    return { ok: false, error: 'Periksa isian tutup buku.', code: 'VALIDASI', fieldErrors: fields }
  }
  if (!day.ok || !dihitung.ok || !catatan.ok) {
    return { ok: false, error: 'Periksa isian tutup buku.', code: 'VALIDASI' }
  }

  try {
    const closure = await close({ tanggal: day.value, dihitung: dihitung.value, catatan: catatan.value })
    revalidatePath('/kas')
    revalidatePath('/')
    return { ok: true, data: closure }
  } catch (e) {
    const err = dbError(e)
    if (err.code === 'SUDAH_DITUTUP') {
      return { ok: false, error: 'Buku hari ini sudah ditutup.', code: err.code }
    }
    if (err.code === 'VALIDASI' && catatan.value.trim().length < 8) {
      return {
        ok: false,
        error: 'Ada selisih: catatan wajib diisi minimal 8 karakter.',
        code: err.code,
        fieldErrors: { catatan: 'Minimal 8 karakter saat ada selisih.' },
      }
    }
    return fail(e)
  }
}
