'use server'

// Auth actions: the only two unauthenticated writes, plus the PIN change.
// Login is a PIN lookup through the HMAC index, then scrypt to prove it
// (ADR 0005). The throttle stays before the hash so a wrong PIN costs the same
// as an unknown one.
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import {
  endSession,
  hashPin,
  requireSession,
  startSession,
  throttleCheck,
  throttleClear,
  throttleFail,
  throttleKey,
  verifyPin,
} from '@/lib/auth'
import { AppError, dbError } from '@/lib/db'
import type { Role } from '@/lib/roles'
import {
  changeOwnPin,
  findUserByPinIndex,
  findUsersWithoutPinIndex,
  getSessionUser,
  noteLogin,
  pinHashOf,
  pinIndexOf,
} from '@/lib/users'
import { fieldsOf, pin as parsePin, type ActionResult } from '@/lib/validate'

export type { ActionResult } from '@/lib/validate'

export async function login(input: { pin: string; next?: string }): Promise<ActionResult<null>> {
  const parsed = parsePin(input?.pin, 'pin')
  if (!parsed.ok) return { ok: false, error: 'PIN tidak valid.', code: 'VALIDASI', fieldErrors: parsed.fields }

  const key = throttleKey({ headers: (await headers()) as unknown as Headers })
  const gate = throttleCheck(key)
  if (!gate.ok) {
    return {
      ok: false,
      error: `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(gate.retryAfterSec / 60)} menit.`,
      code: 'PIN_THROTTLED',
    }
  }

  let uid: string | null = null
  const index = pinIndexOf(parsed.value)

  try {
    const found = await findUserByPinIndex(index)
    let backfill = false
    if (found && (await verifyPin(parsed.value, found.pinHash))) {
      uid = found.id
    } else if (!found) {
      // Rows migrated from 0.1.0 have no index yet (scrypt cannot be reversed).
      // One scan on first login writes it, and the next login is an index hit.
      for (const legacy of await findUsersWithoutPinIndex()) {
        if (await verifyPin(parsed.value, legacy.pinHash)) {
          uid = legacy.id
          backfill = true
          break
        }
      }
    }
    if (!uid) {
      throttleFail(key)
      return { ok: false, error: 'PIN salah.', code: 'PIN_SALAH', fieldErrors: { pin: 'PIN salah.' } }
    }
    throttleClear(key)
    await noteLogin(uid, backfill ? index : undefined)
    await startSession(uid)
    const user = await getSessionUser(uid)
    redirect(safeNext(input?.next, user?.role ?? 'kasir'))
  } catch (e) {
    const err = dbError(e)
    return { ok: false, error: err.message, code: err.code }
  }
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

export async function changePin(input: {
  pinLama: string
  pinBaru: string
  pinUlang: string
}): Promise<ActionResult<null>> {
  const user = await requireSession()
  const lama = parsePin(input?.pinLama, 'pinLama')
  const baru = parsePin(input?.pinBaru, 'pinBaru')
  const ulang = parsePin(input?.pinUlang, 'pinUlang')
  if (!lama.ok || !baru.ok || !ulang.ok) {
    return {
      ok: false,
      error: 'Periksa PIN yang diisi.',
      code: 'VALIDASI',
      fieldErrors: fieldsOf(lama, baru, ulang),
    }
  }
  if (baru.value !== ulang.value) {
    return {
      ok: false,
      error: 'PIN baru dan ulangi PIN tidak sama.',
      code: 'VALIDASI',
      fieldErrors: { pinUlang: 'PIN tidak sama.' },
    }
  }

  try {
    const stored = await pinHashOf(user.uid)
    if (!stored || !(await verifyPin(lama.value, stored))) {
      return { ok: false, error: 'PIN lama salah.', code: 'PIN_SALAH', fieldErrors: { pinLama: 'PIN salah.' } }
    }
    await changeOwnPin(user.uid, await hashPin(baru.value), pinIndexOf(baru.value))
    return { ok: true, data: null }
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message, code: e.code }
    const err = dbError(e)
    return { ok: false, error: err.message, code: err.code }
  }
}
