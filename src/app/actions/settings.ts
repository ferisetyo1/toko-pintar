'use server'

// Settings actions: one row (`id = 'toko'`), one write. Password crypto stays
// in lib/auth; this file re-checks the session, shapes the input and
// revalidates. `changePassword` is reused, never re-implemented.
import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import {
  requireRole,
  requireSession,
  throttleCheck,
  throttleClear,
  throttleFail,
  throttleKey,
} from '@/lib/auth'
import { dbError } from '@/lib/db'
import { saveSettings as persistSettings, type Settings } from '@/lib/settings'
import {
  fieldsOf,
  int,
  oneOf,
  text,
  type ActionResult,
  type Parsed,
} from '@/lib/validate'
import { changePassword } from './auth'

export type { ActionResult } from '@/lib/validate'

/** Free-text columns are `not null default ''`: empty is valid, too long is not. */
const bebas = (v: unknown, field: string, max: number): Parsed<string> =>
  text(typeof v === 'string' ? v : '', { field, max, min: 0 })

const flag = (v: unknown, field: string): Parsed<boolean> =>
  typeof v === 'boolean' ? { ok: true, value: v } : { ok: false, fields: { [field]: 'Nilai tidak valid.' } }

export async function saveSettings(input: {
  namaToko: string
  alamat?: string
  telepon?: string
  kasirNama: string
  ppnAktif: boolean
  ppnPersen?: number | string
  strukFooter?: string
  strukLebar?: '58' | '80'
  izinkanStokMinus: boolean
}): Promise<ActionResult<Settings>> {
  const guard = await requireRole('pemilik')
  if (!guard.ok) return guard

  const namaToko = text(input?.namaToko, { field: 'namaToko', max: 80 })
  const alamat = bebas(input?.alamat, 'alamat', 200)
  const telepon = bebas(input?.telepon, 'telepon', 30)
  const kasirNama = text(input?.kasirNama, { field: 'kasirNama', max: 40 })
  const strukFooter = bebas(input?.strukFooter, 'strukFooter', 240)
  const strukLebar = oneOf(input?.strukLebar ?? '80', ['58', '80'], 'strukLebar')
  const ppnAktif = flag(input?.ppnAktif, 'ppnAktif')
  const izinkanStokMinus = flag(input?.izinkanStokMinus, 'izinkanStokMinus')

  // Percent only matters while the tax is on; off always stores 0. The DB check
  // `not ppn_aktif or ppn_persen > 0` must fail in the form, never as SQLSTATE.
  const ppnPersen: Parsed<number> =
    ppnAktif.ok && ppnAktif.value
      ? int(input?.ppnPersen, { field: 'ppnPersen', min: 1, max: 100 })
      : { ok: true, value: 0 }

  if (
    !namaToko.ok ||
    !alamat.ok ||
    !telepon.ok ||
    !kasirNama.ok ||
    !strukFooter.ok ||
    !strukLebar.ok ||
    !ppnAktif.ok ||
    !izinkanStokMinus.ok ||
    !ppnPersen.ok
  ) {
    const fieldErrors = fieldsOf(
      namaToko,
      alamat,
      telepon,
      kasirNama,
      strukFooter,
      strukLebar,
      ppnAktif,
      izinkanStokMinus,
      ppnPersen,
    )
    if (!ppnPersen.ok) fieldErrors.ppnPersen = 'Persen PPN harus 1–100.'
    return { ok: false, error: 'Periksa isian.', code: 'VALIDASI', fieldErrors }
  }

  try {
    const saved = await persistSettings({
      namaToko: namaToko.value,
      alamat: alamat.value,
      telepon: telepon.value,
      kasirNama: kasirNama.value,
      ppnAktif: ppnAktif.value,
      ppnPersen: ppnPersen.value,
      strukFooter: strukFooter.value,
      strukLebar: strukLebar.value,
      izinkanStokMinus: izinkanStokMinus.value,
    })
    revalidatePath('/pengaturan')
    revalidatePath('/')
    revalidatePath('/kas')
    revalidatePath('/member')
    return { ok: true, data: saved }
  } catch (e) {
    const err = dbError(e)
    return { ok: false, error: err.message, code: err.code }
  }
}

/**
 * Password change with revalidation, plus the throttle `changePassword` does
 * not carry. Failure counting is per IP and separate from login's window.
 */
export async function updatePassword(input: {
  passwordLama: string
  passwordBaru: string
  passwordUlang: string
}): Promise<ActionResult<null>> {
  await requireSession()

  const key = `ubah-sandi:${throttleKey({ headers: (await headers()) as unknown as Headers })}`
  const gate = throttleCheck(key)
  if (!gate.ok) {
    return {
      ok: false,
      error: `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(gate.retryAfterSec / 60)} menit.`,
      code: 'LOGIN_THROTTLED',
    }
  }

  const result = await changePassword(input)
  if (result.ok) {
    throttleClear(key)
    revalidatePath('/pengaturan')
    revalidatePath('/')
    revalidatePath('/kas')
    revalidatePath('/masuk')
  } else if (result.code === 'LOGIN_SALAH') {
    throttleFail(key)
  }
  return result
}
