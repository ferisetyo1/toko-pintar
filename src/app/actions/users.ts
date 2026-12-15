'use server'

// Owner-only user management. Every action re-checks the role on the server:
// hiding the tab is a courtesy, not the lock (ADR 0005).
import { revalidatePath } from 'next/cache'
import { hashPin, requireRole } from '@/lib/auth'
import { dbError } from '@/lib/db'
import { ROLES, type Role } from '@/lib/roles'
import {
  createUser,
  pinIndexOf,
  resetUserPin,
  setUserArchived,
  updateUser as persistUser,
  type UserRow,
} from '@/lib/users'
import { fieldsOf, oneOf, pin as parsePin, text, uuid, type ActionResult } from '@/lib/validate'

export type { ActionResult } from '@/lib/validate'

const fail = (e: unknown): ActionResult<never> => {
  const err = dbError(e)
  return { ok: false, error: err.message, code: err.code, fieldErrors: err.fields }
}

const nama = (v: unknown) => text(v, { field: 'nama', max: 40 })
const peran = (v: unknown) => oneOf<Role>(v, ROLES, 'role')

export async function addUser(input: {
  nama: string
  role: string
  pin: string
}): Promise<ActionResult<UserRow>> {
  const guard = await requireRole('pemilik')
  if (!guard.ok) return guard

  const n = nama(input?.nama)
  const r = peran(input?.role)
  const p = parsePin(input?.pin, 'pin')
  if (!n.ok || !r.ok || !p.ok) {
    return { ok: false, error: 'Periksa isian pengguna.', code: 'VALIDASI', fieldErrors: fieldsOf(n, r, p) }
  }

  try {
    const row = await createUser({
      nama: n.value,
      role: r.value,
      pinHash: await hashPin(p.value),
      pinIndex: pinIndexOf(p.value),
    })
    revalidatePath('/pengaturan')
    return { ok: true, data: row }
  } catch (e) {
    return fail(e)
  }
}

export async function updateUser(input: {
  id: string
  nama: string
  role: string
}): Promise<ActionResult<null>> {
  const guard = await requireRole('pemilik')
  if (!guard.ok) return guard

  const id = uuid(input?.id, 'id')
  const n = nama(input?.nama)
  const r = peran(input?.role)
  if (!id.ok || !n.ok || !r.ok) {
    return { ok: false, error: 'Periksa isian pengguna.', code: 'VALIDASI', fieldErrors: fieldsOf(id, n, r) }
  }

  try {
    await persistUser(id.value, { nama: n.value, role: r.value })
    revalidatePath('/pengaturan')
    return { ok: true, data: null }
  } catch (e) {
    return fail(e)
  }
}

export async function resetPin(input: { id: string; pin: string }): Promise<ActionResult<null>> {
  const guard = await requireRole('pemilik')
  if (!guard.ok) return guard

  const id = uuid(input?.id, 'id')
  const p = parsePin(input?.pin, 'pin')
  if (!id.ok || !p.ok) {
    return { ok: false, error: 'Periksa isian PIN.', code: 'VALIDASI', fieldErrors: fieldsOf(id, p) }
  }

  try {
    await resetUserPin(id.value, await hashPin(p.value), pinIndexOf(p.value))
    revalidatePath('/pengaturan')
    return { ok: true, data: null }
  } catch (e) {
    return fail(e)
  }
}

export async function archiveUser(input: { id: string; arsip: boolean }): Promise<ActionResult<null>> {
  const guard = await requireRole('pemilik')
  if (!guard.ok) return guard

  const id = uuid(input?.id, 'id')
  if (!id.ok) {
    return { ok: false, error: 'Pengguna tidak valid.', code: 'VALIDASI', fieldErrors: fieldsOf(id) }
  }

  try {
    await setUserArchived(id.value, input?.arsip !== false, guard.user.uid)
    revalidatePath('/pengaturan')
    return { ok: true, data: null }
  } catch (e) {
    return fail(e)
  }
}
