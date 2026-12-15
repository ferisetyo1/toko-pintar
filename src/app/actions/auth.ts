'use server'

// Auth actions: the only two unauthenticated writes, plus the password change.
// Login looks the active row up by email, then scrypt proves the password.
// The throttle stays before the hash so a wrong password costs the same as an
// unknown email.
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import {
  endSession,
  hashPassword,
  requireSession,
  startSession,
  throttleCheck,
  throttleClear,
  throttleFail,
  throttleKey,
  verifyPassword,
} from '@/lib/auth'
import { AppError, dbError } from '@/lib/db'
import type { Role } from '@/lib/roles'
import {
  changeOwnPassword,
  findUserByEmail,
  getSessionUser,
  noteLogin,
  passwordHashOf,
} from '@/lib/users'
import {
  email as parseEmail,
  fieldsOf,
  password as parsePassword,
  type ActionResult,
} from '@/lib/validate'

export type { ActionResult } from '@/lib/validate'

export async function login(input: {
  email: string
  password: string
  next?: string
}): Promise<ActionResult<null>> {
  const parsedEmail = parseEmail(input?.email, 'email')
  const parsedPassword = parsePassword(input?.password, 'password')
  if (!parsedEmail.ok || !parsedPassword.ok) {
    return {
      ok: false,
      error: 'Periksa email dan kata sandi.',
      code: 'VALIDASI',
      fieldErrors: fieldsOf(parsedEmail, parsedPassword),
    }
  }

  const key = throttleKey({ headers: (await headers()) as unknown as Headers })
  const gate = throttleCheck(key)
  if (!gate.ok) {
    return {
      ok: false,
      error: `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(gate.retryAfterSec / 60)} menit.`,
      code: 'LOGIN_THROTTLED',
    }
  }

  let target: string
  try {
    let uid: string | null = null
    const found = await findUserByEmail(parsedEmail.value)
    if (found && (await verifyPassword(parsedPassword.value, found.passwordHash))) {
      uid = found.id
    }
    if (!uid) {
      throttleFail(key)
      return {
        ok: false,
        error: 'Email atau kata sandi salah.',
        code: 'LOGIN_SALAH',
        fieldErrors: { password: 'Email atau kata sandi salah.' },
      }
    }
    throttleClear(key)
    await noteLogin(uid)
    await startSession(uid)
    const user = await getSessionUser(uid)
    target = safeNext(input?.next, user?.role ?? 'kasir')
  } catch (e) {
    const err = dbError(e)
    return { ok: false, error: err.message, code: err.code }
  }
  // Outside the try: `redirect` throws NEXT_REDIRECT, which is control flow, not an error.
  redirect(target)
}

/** Only an in-shop absolute path; anything else lands on the role's home. */
function safeNext(next: unknown, role: Role): string {
  const home = role === 'kasir' ? '/kasir' : '/'
  if (typeof next !== 'string') return home
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/masuk')) return home
  return next
}

/** Clears the cookie. Safe without a session: the redirect is the point. */
export async function logout(): Promise<ActionResult<null>> {
  await endSession()
  redirect('/masuk')
}

export async function changePassword(input: {
  passwordLama: string
  passwordBaru: string
  passwordUlang: string
}): Promise<ActionResult<null>> {
  const user = await requireSession()
  const lama = parsePassword(input?.passwordLama, 'passwordLama')
  const baru = parsePassword(input?.passwordBaru, 'passwordBaru')
  const ulang = parsePassword(input?.passwordUlang, 'passwordUlang')
  if (!lama.ok || !baru.ok || !ulang.ok) {
    return {
      ok: false,
      error: 'Periksa kata sandi yang diisi.',
      code: 'VALIDASI',
      fieldErrors: fieldsOf(lama, baru, ulang),
    }
  }
  if (baru.value !== ulang.value) {
    return {
      ok: false,
      error: 'Kata sandi baru dan ulangi kata sandi tidak sama.',
      code: 'VALIDASI',
      fieldErrors: { passwordUlang: 'Kata sandi tidak sama.' },
    }
  }

  try {
    const stored = await passwordHashOf(user.uid)
    if (!stored || !(await verifyPassword(lama.value, stored))) {
      return {
        ok: false,
        error: 'Kata sandi lama salah.',
        code: 'LOGIN_SALAH',
        fieldErrors: { passwordLama: 'Kata sandi salah.' },
      }
    }
    await changeOwnPassword(user.uid, await hashPassword(baru.value))
    return { ok: true, data: null }
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message, code: e.code }
    const err = dbError(e)
    return { ok: false, error: err.message, code: err.code }
  }
}
