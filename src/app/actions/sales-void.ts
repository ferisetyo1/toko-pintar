'use server'

// Void action: shape check, then one module call (architecture §3, §4.2).
// The typed `no_struk` and the reason are re-verified server-side; a stale page
// cannot void a sale with a different number.
import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { dbError } from '@/lib/db'
import { voidSale as voidSaleRow, type VoidSaleResult } from '@/lib/sales-void'
import { fieldsOf, text, uuid, type ActionResult } from '@/lib/validate'

export type { ActionResult } from '@/lib/validate'

export async function voidSale(input: {
  id: string
  alasan: string
  konfirmasi: string
}): Promise<ActionResult<VoidSaleResult>> {
  const guard = await requireRole('pemilik', 'admin')
  if (!guard.ok) return guard

  const id = uuid(input?.id, 'id')
  const alasan = text(input?.alasan, { field: 'alasan', min: 8, max: 200 })
  const konfirmasi = text(input?.konfirmasi, { field: 'konfirmasi', min: 1, max: 40 })

  const fields = fieldsOf(id, alasan, konfirmasi)
  if (Object.keys(fields).length > 0) {
    return { ok: false, error: 'Periksa isian void.', code: 'VALIDASI', fieldErrors: fields }
  }
  if (!id.ok || !alasan.ok || !konfirmasi.ok) {
    return { ok: false, error: 'Periksa isian void.', code: 'VALIDASI' }
  }

  try {
    const result = await voidSaleRow({
      id: id.value,
      alasan: alasan.value,
      konfirmasi: konfirmasi.value,
    })
    revalidatePath('/transaksi')
    revalidatePath('/')
    revalidatePath('/kas')
    revalidatePath('/laporan')
    revalidatePath('/stok')
    return { ok: true, data: result }
  } catch (e) {
    const err = dbError(e)
    return { ok: false, error: err.message, code: err.code, fieldErrors: err.fields }
  }
}
