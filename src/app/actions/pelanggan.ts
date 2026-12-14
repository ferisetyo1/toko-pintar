'use server'

// Customer/member actions. A member is a pelanggan row (architecture §9.4).
import { revalidatePath } from 'next/cache'
import { requireSession } from '@/lib/auth'
import { dbError } from '@/lib/db'
import {
  savePelanggan as persistPelanggan,
  setCustomerArchived as persistArchive,
  updateCustomer as persistUpdate,
  type PelangganRow,
} from '@/lib/pelanggan'
import { fieldsOf, text, uuid, type ActionResult } from '@/lib/validate'

export type { ActionResult } from '@/lib/validate'

const fail = (e: unknown): ActionResult<never> => {
  const err = dbError(e)
  return { ok: false, error: err.message, code: err.code, fieldErrors: err.fields }
}

const teleponRe = /^[+()\d][-+() \d]{5,24}$/

function parseBody(input: { nama?: string; telepon?: string; catatan?: string }) {
  const nama = text(input?.nama, { field: 'nama', max: 80 })
  const telepon = text(input?.telepon ?? '', { field: 'telepon', max: 25, min: 0 })
  const catatan = text(input?.catatan ?? '', { field: 'catatan', max: 300, min: 0 })
  return { nama, telepon, catatan }
}

export async function addCustomer(input: {
  id?: string
  nama: string
  telepon?: string
  catatan?: string
}): Promise<ActionResult<PelangganRow>> {
  await requireSession()
  const body = parseBody(input)
  const id = input?.id ? uuid(input.id, 'id') : null
  const fields = fieldsOf(body.nama, body.telepon, body.catatan, ...(id ? [id] : []))
  if (body.telepon.ok && body.telepon.value && !teleponRe.test(body.telepon.value)) {
    fields.telepon = 'Nomor telepon tidak valid.'
  }
  if (Object.keys(fields).length > 0) {
    return { ok: false, error: 'Periksa isian member.', code: 'VALIDASI', fieldErrors: fields }
  }
  if (!body.nama.ok) return { ok: false, error: 'Nama wajib diisi.', code: 'VALIDASI' }

  try {
    const row = await persistPelanggan({
      id: id?.ok ? id.value : undefined,
      nama: body.nama.value,
      telepon: body.telepon.ok ? body.telepon.value : '',
      catatan: body.catatan.ok ? body.catatan.value : '',
    })
    revalidatePath('/member')
    revalidatePath('/kasbon')
    revalidatePath('/kasir')
    return { ok: true, data: row }
  } catch (e) {
    return fail(e)
  }
}

export async function updateCustomer(input: {
  id: string
  nama: string
  telepon?: string
  catatan?: string
}): Promise<ActionResult<PelangganRow>> {
  await requireSession()
  const id = uuid(input?.id, 'id')
  const body = parseBody(input)
  const fields = fieldsOf(id, body.nama, body.telepon, body.catatan)
  if (body.telepon.ok && body.telepon.value && !teleponRe.test(body.telepon.value)) {
    fields.telepon = 'Nomor telepon tidak valid.'
  }
  if (Object.keys(fields).length > 0) {
    return { ok: false, error: 'Periksa isian member.', code: 'VALIDASI', fieldErrors: fields }
  }
  if (!id.ok || !body.nama.ok) return { ok: false, error: 'Data member tidak valid.', code: 'VALIDASI' }

  try {
    const row = await persistUpdate({
      id: id.value,
      nama: body.nama.value,
      telepon: body.telepon.ok ? body.telepon.value : '',
      catatan: body.catatan.ok ? body.catatan.value : '',
    })
    revalidatePath('/member')
    revalidatePath('/kasbon')
    revalidatePath('/kasir')
    return { ok: true, data: row }
  } catch (e) {
    return fail(e)
  }
}

export async function setCustomerArchived(input: {
  id: string
  arsip: boolean
}): Promise<ActionResult<null>> {
  await requireSession()
  const id = uuid(input?.id, 'id')
  if (!id.ok) return { ok: false, error: 'Member tidak valid.', code: 'VALIDASI', fieldErrors: id.fields }
  if (typeof input?.arsip !== 'boolean') {
    return { ok: false, error: 'Status arsip tidak valid.', code: 'VALIDASI', fieldErrors: { arsip: 'Wajib diisi.' } }
  }
  try {
    await persistArchive(id.value, input.arsip)
    revalidatePath('/member')
    revalidatePath('/kasbon')
    revalidatePath('/kasir')
    return { ok: true, data: null }
  } catch (e) {
    return fail(e)
  }
}
