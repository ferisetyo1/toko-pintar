'use server'

// Auth actions: the only two unauthenticated writes, plus PIN change.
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
import { getSettings, updatePinHash } from '@/lib/settings'
import { fieldsOf, pin as parsePin, type ActionResult } from '@/lib/validate'

export type { ActionResult } from '@/lib/validate'

/**
 * PIN check → signed cookie. Failure counting happens before the hash so a
 * wrong PIN costs the same as an unknown shop, and success clears the window.
 */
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

  try {
    const settings = await getSettings()
    const cocok = settings ? await verifyPin(parsed.value, settings.pinHash) : false
    if (!cocok) {
      throttleFail(key)
      return { ok: false, error: 'PIN salah.', code: 'PIN_SALAH', fieldErrors: { pin: 'PIN salah.' } }
    }
    throttleClear(key)
    await startSession('pemilik')
  } catch (e) {
    const err = dbError(e)
    return { ok: false, error: err.message, code: err.code }
  }
  redirect(safeNext(input?.next))
}

/** Only an in-shop absolute path; anything else lands on the register. */
function safeNext(next: unknown): string {
  if (typeof next !== 'string') return '/kasir'
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/masuk')) return '/kasir'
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
  await requireSession()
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
    const settings = await getSettings()
    if (!settings || !(await verifyPin(lama.value, settings.pinHash))) {
      return { ok: false, error: 'PIN lama salah.', code: 'PIN_SALAH', fieldErrors: { pinLama: 'PIN salah.' } }
    }
    await updatePinHash(await hashPin(baru.value))
    return { ok: true, data: null }
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message, code: e.code }
    const err = dbError(e)
    return { ok: false, error: err.message, code: err.code }
  }
}
