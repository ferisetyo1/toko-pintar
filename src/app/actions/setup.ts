'use server'

// First run: create the shop row. The `WHERE NOT EXISTS` insert is the lock, so
// the action is safe even when two tabs submit at once.
import { revalidatePath } from 'next/cache'
import { hashPassword, startSession } from '@/lib/auth'
import { AppError } from '@/lib/db'
import { setupShop as insertShop } from '@/lib/settings'
import {
  email as parseEmail,
  fieldsOf,
  password as parsePassword,
  text,
  type ActionResult,
} from '@/lib/validate'

export type { ActionResult } from '@/lib/validate'

export async function setupShop(input: {
  namaToko: string
  email: string
  password: string
  passwordUlang?: string
}): Promise<ActionResult<null>> {
  const nama = text(input?.namaToko, { field: 'namaToko', max: 80 })
  const email = parseEmail(input?.email, 'email')
  const password = parsePassword(input?.password, 'password')
  const ulang = input?.passwordUlang === undefined ? null : parsePassword(input.passwordUlang, 'passwordUlang')
  if (!nama.ok || !email.ok || !password.ok || (ulang && !ulang.ok)) {
    return {
      ok: false,
      error: 'Periksa isian.',
      code: 'VALIDASI',
      fieldErrors: fieldsOf(nama, email, password, ...(ulang ? [ulang] : [])),
    }
  }
  if (ulang && (ulang.ok ? ulang.value : '') !== password.value) {
    return {
      ok: false,
      error: 'Kata sandi dan ulangi kata sandi tidak sama.',
      code: 'VALIDASI',
      fieldErrors: { passwordUlang: 'Kata sandi tidak sama.' },
    }
  }

  try {
    const owner = await insertShop({
      namaToko: nama.value,
      kasirNama: 'Pemilik',
      email: email.value,
      passwordHash: await hashPassword(password.value),
    })
    await startSession(owner)
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message, code: e.code }
    throw e
  }
  revalidatePath('/')
  revalidatePath('/kasir')
  return { ok: true, data: null }
}
