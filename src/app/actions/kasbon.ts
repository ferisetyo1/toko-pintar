'use server'

// Kasbon actions: create a manual debt, pay one, write one off. Every money
// rule lives in lib/kasbon; these parse, authorize and revalidate.
import { revalidatePath } from 'next/cache'
import { requireSession } from '@/lib/auth'
import { dbError, isDbError } from '@/lib/db'
import {
  createKasbon as persistCreate,
  findPayment,
  payKasbon as persistPay,
  writeOffKasbon as persistWriteOff,
  type KasbonRow,
  type PayKasbonResult,
} from '@/lib/kasbon'
import { formatRupiah, parseRupiah, RUPIAH_MAKS } from '@/lib/money'
import { fieldsOf, tanggal, text, uuid, type ActionResult } from '@/lib/validate'

export type { ActionResult } from '@/lib/validate'

const fail = (e: unknown): ActionResult<never> => {
  const err = dbError(e)
  return { ok: false, error: err.message, code: err.code, fieldErrors: err.fields }
}

/** Owner-typed rupiah: `parseRupiah` accepts "180.000" and "Rp 180.000". */
function nominalField(v: unknown): { value?: number; error?: string } {
  const n = parseRupiah(v)
  if (n === null) return { error: 'Nominal tidak valid.' }
  if (n <= 0) return { error: 'Nominal harus lebih dari 0.' }
  if (n > RUPIAH_MAKS) return { error: `Maksimal ${formatRupiah(RUPIAH_MAKS)}.` }
  return { value: n }
}

export async function createKasbon(input: {
  pelangganId: string
  nominal: number | string
  keterangan?: string
  jatuhTempo?: string
}): Promise<ActionResult<KasbonRow>> {
  await requireSession()

  const pelangganId = uuid(input?.pelangganId, 'pelangganId')
  const nominal = nominalField(input?.nominal)
  const keterangan = text(input?.keterangan ?? '', { field: 'keterangan', max: 200, min: 0 })
  const jatuhTempo = input?.jatuhTempo ? tanggal(input.jatuhTempo, 'jatuhTempo') : null

  const fields = fieldsOf(pelangganId, keterangan)
  if (jatuhTempo) Object.assign(fields, fieldsOf(jatuhTempo))
  if (nominal.error) fields.nominal = nominal.error
  if (Object.keys(fields).length > 0 || !pelangganId.ok || nominal.value === undefined) {
    return { ok: false, error: 'Periksa isian kasbon.', code: 'VALIDASI', fieldErrors: fields }
  }

  try {
    const row = await persistCreate({
      pelangganId: pelangganId.value,
      nominal: nominal.value,
      keterangan: keterangan.ok ? keterangan.value : '',
      jatuhTempo: jatuhTempo && jatuhTempo.ok ? jatuhTempo.value : undefined,
    })
    revalidatePath('/kasbon')
    revalidatePath('/member')
    revalidatePath('/')
    return { ok: true, data: row }
  } catch (e) {
    return fail(e)
  }
}

export async function payKasbon(input: {
  kasbonId: string
  nominal: number | string
  keterangan?: string
  idempotencyKey: string
}): Promise<ActionResult<PayKasbonResult>> {
  await requireSession()

  const kasbonId = uuid(input?.kasbonId, 'kasbonId')
  const nominal = nominalField(input?.nominal)
  const keterangan = text(input?.keterangan ?? '', { field: 'keterangan', max: 200, min: 0 })
  const key = text(input?.idempotencyKey, { field: 'idempotencyKey', max: 100 })

  const fields = fieldsOf(kasbonId, keterangan, key)
  if (nominal.error) fields.nominal = nominal.error
  if (Object.keys(fields).length > 0 || !kasbonId.ok || nominal.value === undefined || !key.ok) {
    return { ok: false, error: 'Periksa nominal pembayaran.', code: 'VALIDASI', fieldErrors: fields }
  }

  try {
    const result = await persistPay({
      id: kasbonId.value,
      nominal: nominal.value,
      keterangan: keterangan.ok ? keterangan.value : '',
      idempotencyKey: key.value,
    })
    revalidatePath('/kasbon')
    revalidatePath(`/kasbon/${kasbonId.value}`)
    revalidatePath('/kas')
    revalidatePath('/')
    return { ok: true, data: result }
  } catch (e) {
    // Same submission retried: the first attempt already committed. No second
    // kas entry, no second payment row — return the original one.
    if (isDbError(e, '23505', 'kasbon_payments_idempotency_key_key')) {
      const replay = await findPayment(key.value).catch(() => null)
      if (replay) return { ok: true, data: replay }
    }
    return fail(e)
  }
}

export async function writeOffKasbon(input: {
  kasbonId: string
  alasan: string
}): Promise<ActionResult<KasbonRow>> {
  await requireSession()

  const kasbonId = uuid(input?.kasbonId, 'kasbonId')
  const alasan = text(input?.alasan, { field: 'alasan', max: 200, min: 8 })
  if (!kasbonId.ok || !alasan.ok) {
    return {
      ok: false,
      error: 'Periksa alasan penghapusan.',
      code: 'VALIDASI',
      fieldErrors: fieldsOf(kasbonId, alasan),
    }
  }

  try {
    const row = await persistWriteOff({ id: kasbonId.value, alasan: alasan.value })
    revalidatePath('/kasbon')
    revalidatePath(`/kasbon/${kasbonId.value}`)
    revalidatePath('/')
    return { ok: true, data: row }
  } catch (e) {
    return fail(e)
  }
}
