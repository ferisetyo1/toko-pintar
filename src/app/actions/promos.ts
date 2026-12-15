'use server'

// Promo actions: owner/admin only (area `promo`), parsed then persisted.
import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { dbError } from '@/lib/db'
import { setPromoAktif as setAktif, savePromo as persist, type PromoInput } from '@/lib/promos'
import type { Promo } from '@/lib/promo'
import { fieldsOf, int, oneOf, tanggal, text, uuid, type ActionResult } from '@/lib/validate'

export type { ActionResult } from '@/lib/validate'

const fail = (e: unknown): ActionResult<never> => {
  const err = dbError(e)
  return { ok: false, error: err.message, code: err.code, fieldErrors: err.fields }
}

export async function savePromo(input: {
  id?: string
  nama: string
  tipe: string
  nilai: number | string
  minimalBelanja: number | string
  khususMember?: boolean
  mulai: string
  selesai: string
  aktif?: boolean
}): Promise<ActionResult<Promo>> {
  const guard = await requireRole('pemilik', 'admin')
  if (!guard.ok) return guard

  const id = input?.id ? uuid(input.id, 'id') : null
  const nama = text(input?.nama, { field: 'nama', max: 60 })
  const tipe = oneOf(input?.tipe, ['persen', 'nominal'] as const, 'tipe')
  const nilai = int(input?.nilai, { field: 'nilai', min: 1, max: 2_000_000_000 })
  const minimalBelanja = int(input?.minimalBelanja ?? 0, { field: 'minimalBelanja', min: 0, max: 2_000_000_000 })
  const mulai = tanggal(input?.mulai, 'mulai')
  const selesai = tanggal(input?.selesai, 'selesai')

  const checked = [nama, tipe, nilai, minimalBelanja, mulai, selesai, ...(id ? [id] : [])]
  if (checked.some((r) => !r.ok)) {
    return { ok: false, error: 'Periksa isian promo.', code: 'VALIDASI', fieldErrors: fieldsOf(...checked) }
  }
  if (!nama.ok || !tipe.ok || !nilai.ok || !minimalBelanja.ok || !mulai.ok || !selesai.ok) {
    return { ok: false, error: 'Periksa isian promo.', code: 'VALIDASI' }
  }
  const fields: Record<string, string> = {}
  if (tipe.value === 'persen' && nilai.value > 100) fields.nilai = 'Diskon persen maksimal 100.'
  if (selesai.value < mulai.value) fields.selesai = 'Tanggal selesai harus sama atau setelah mulai.'
  if (Object.keys(fields).length > 0) {
    return { ok: false, error: 'Periksa isian promo.', code: 'VALIDASI', fieldErrors: fields }
  }

  try {
    const row = await persist({
      id: id?.ok ? id.value : undefined,
      nama: nama.value,
      tipe: tipe.value,
      nilai: nilai.value,
      minimalBelanja: minimalBelanja.value,
      khususMember: Boolean(input?.khususMember),
      mulai: mulai.value,
      selesai: selesai.value,
      aktif: input?.aktif === undefined ? true : Boolean(input.aktif),
    } satisfies PromoInput)
    revalidatePath('/promo')
    revalidatePath('/kasir')
    return { ok: true, data: row }
  } catch (e) {
    return fail(e)
  }
}

export async function setPromoAktif(input: { id: string; aktif: boolean }): Promise<ActionResult<null>> {
  const guard = await requireRole('pemilik', 'admin')
  if (!guard.ok) return guard
  const id = uuid(input?.id, 'id')
  if (!id.ok) return { ok: false, error: 'Promo tidak valid.', code: 'VALIDASI', fieldErrors: id.fields }
  try {
    await setAktif(id.value, Boolean(input?.aktif))
    revalidatePath('/promo')
    revalidatePath('/kasir')
    return { ok: true, data: null }
  } catch (e) {
    return fail(e)
  }
}
