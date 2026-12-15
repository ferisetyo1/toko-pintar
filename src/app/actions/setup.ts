'use server'

// First run: create the shop row. The `WHERE NOT EXISTS` insert is the lock, so
// the action is safe even when two tabs submit at once.
import { revalidatePath } from 'next/cache'
import { hashPin, startSession } from '@/lib/auth'
import { AppError } from '@/lib/db'
import { setupShop as insertShop } from '@/lib/settings'
import { fieldsOf, text, pin as parsePin, type ActionResult } from '@/lib/validate'

export type { ActionResult } from '@/lib/validate'

export async function setupShop(input: {
  namaToko: string
  pin: string
  pinUlang?: string
}): Promise<ActionResult<null>> {
  const nama = text(input?.namaToko, { field: 'namaToko', max: 80 })
  const pin = parsePin(input?.pin, 'pin')
  const ulang = input?.pinUlang === undefined ? null : parsePin(input.pinUlang, 'pinUlang')
  if (!nama.ok || !pin.ok || (ulang && !ulang.ok)) {
    return {
      ok: false,
      error: 'Periksa isian.',
      code: 'VALIDASI',
      fieldErrors: fieldsOf(nama, pin, ...(ulang ? [ulang] : [])),
    }
  }
  if (ulang && (ulang.ok ? ulang.value : '') !== pin.value) {
    return {
      ok: false,
      error: 'PIN dan ulangi PIN tidak sama.',
      code: 'VALIDASI',
      fieldErrors: { pinUlang: 'PIN tidak sama.' },
    }
  }

  try {
    const owner = await insertShop({
      namaToko: nama.value,
      kasirNama: 'pemilik',
      pinHash: await hashPin(pin.value),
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
