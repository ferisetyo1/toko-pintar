'use server'

// Owner-only user management. Every action re-checks the role on the server:
// hiding the tab is a courtesy, not the lock.
import { revalidatePath } from 'next/cache'
import { hashPassword, requireRole } from '@/lib/auth'
import { dbError } from '@/lib/db'
import { ROLES, type Role } from '@/lib/roles'
import {
  createUser,
  resetUserPassword,
  setUserArchived,
  updateUser as persistUser,
  type UserRow,
} from '@/lib/users'
import {
  email as parseEmail,
  fieldsOf,
  oneOf,
  password as parsePassword,
  text,
  uuid,
  type ActionResult,
} from '@/lib/validate'

export type { ActionResult } from '@/lib/validate'

const fail = (e: unknown): ActionResult<never> => {
  const err = dbError(e)
  return { ok: false, error: err.message, code: err.code, fieldErrors: err.fields }
}

const nama = (v: unknown) => text(v, { field: 'nama', max: 40 })
const peran = (v: unknown) => oneOf<Role>(v, ROLES, 'role')

export async function addUser(input: {
  nama: string
  email: string
  role: string
  password: string
}): Promise<ActionResult<UserRow>> {
  const guard = await requireRole('pemilik')
  if (!guard.ok) return guard

  const n = nama(input?.nama)
  const e = parseEmail(input?.email, 'email')
  const r = peran(input?.role)
  const p = parsePassword(input?.password, 'password')
  if (!n.ok || !e.ok || !r.ok || !p.ok) {
    return { ok: false, error: 'Periksa isian pengguna.', code: 'VALIDASI', fieldErrors: fieldsOf(n, e, r, p) }
  }

  try {
    const row = await createUser({
      nama: n.value,
      email: e.value,
      role: r.value,
      passwordHash: await hashPassword(p.value),
    })
    revalidatePath('/pengaturan')
    return { ok: true, data: row }
  } catch (err) {
    return fail(err)
  }
}

export async function updateUser(input: {
  id: string
  nama: string
  email: string
  role: string
}): Promise<ActionResult<null>> {
  const guard = await requireRole('pemilik')
  if (!guard.ok) return guard

  const id = uuid(input?.id, 'id')
  const n = nama(input?.nama)
  const e = parseEmail(input?.email, 'email')
  const r = peran(input?.role)
  if (!id.ok || !n.ok || !e.ok || !r.ok) {
    return { ok: false, error: 'Periksa isian pengguna.', code: 'VALIDASI', fieldErrors: fieldsOf(id, n, e, r) }
  }

  try {
    await persistUser(id.value, { nama: n.value, email: e.value, role: r.value })
    revalidatePath('/pengaturan')
    return { ok: true, data: null }
  } catch (err) {
    return fail(err)
  }
}

export async function resetPassword(input: { id: string; password: string }): Promise<ActionResult<null>> {
  const guard = await requireRole('pemilik')
  if (!guard.ok) return guard

  const id = uuid(input?.id, 'id')
  const p = parsePassword(input?.password, 'password')
  if (!id.ok || !p.ok) {
    return { ok: false, error: 'Periksa isian kata sandi.', code: 'VALIDASI', fieldErrors: fieldsOf(id, p) }
  }

  try {
    await resetUserPassword(id.value, await hashPassword(p.value))
    revalidatePath('/pengaturan')
    return { ok: true, data: null }
  } catch (err) {
    return fail(err)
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
  } catch (err) {
    return fail(err)
  }
}
