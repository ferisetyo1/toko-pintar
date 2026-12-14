'use server'

// Stock actions: opname and kulakan. Both write the ledger through lib/stock.
import { revalidatePath } from 'next/cache'
import { requireSession } from '@/lib/auth'
import { dbError } from '@/lib/db'
import { RUPIAH_MAKS } from '@/lib/money'
import { adjustStock as adjust, createKulakan as kulakan, findKulakan } from '@/lib/stock'
import { fieldsOf, int, text, uuid, type ActionResult } from '@/lib/validate'

export type { ActionResult } from '@/lib/validate'

const fail = (e: unknown): ActionResult<never> => {
  const err = dbError(e)
  return { ok: false, error: err.message, code: err.code, fieldErrors: err.fields }
}

export async function adjustStock(input: {
  produkId: string
  counted: number | string
  keterangan?: string
}): Promise<ActionResult<{ delta: number }>> {
  const session = await requireSession()
  const produkId = uuid(input?.produkId, 'produkId')
  const counted = int(input?.counted, { field: 'counted', min: 0, max: 1_000_000 })
  const keterangan = text(input?.keterangan ?? '', { field: 'keterangan', max: 200, min: 0 })
  if (!produkId.ok || !counted.ok || !keterangan.ok) {
    return {
      ok: false,
      error: 'Periksa jumlah fisik.',
      code: 'VALIDASI',
      fieldErrors: fieldsOf(produkId, counted, keterangan),
    }
  }
  if (!produkId.ok || !counted.ok) return { ok: false, error: 'Periksa jumlah fisik.', code: 'VALIDASI' }

  try {
    const result = await adjust({
      produkId: produkId.value,
      counted: counted.value,
      keterangan: keterangan.ok ? keterangan.value : '',
      actor: session.actor,
    })
    revalidatePath(`/produk/${produkId.value}`)
    revalidatePath('/produk')
    revalidatePath('/stok')
    revalidatePath('/kasir')
    revalidatePath('/laporan')
    return { ok: true, data: result }
  } catch (e) {
    return fail(e)
  }
}

export async function createKulakan(input: {
  lines: { produkId: string; qty: number | string; hargaSatuan: number | string }[]
  catatan?: string
  idempotencyKey: string
}): Promise<ActionResult<{ kulakanId: string; total: number }>> {
  await requireSession()

  const rawLines = Array.isArray(input?.lines) ? input.lines : []
  if (rawLines.length < 1 || rawLines.length > 50) {
    return { ok: false, error: 'Kulakan butuh 1–50 baris.', code: 'VALIDASI' }
  }

  const catatan = text(input?.catatan ?? '', { field: 'catatan', max: 200, min: 0 })
  const key = text(input?.idempotencyKey, { field: 'idempotencyKey', max: 100 })
  if (!catatan.ok || !key.ok) {
    return { ok: false, error: 'Periksa isian kulakan.', code: 'VALIDASI', fieldErrors: fieldsOf(catatan, key) }
  }

  const fields: Record<string, string> = {}
  const lines: { produkId: string; qty: number; hargaSatuan: number }[] = []
  for (const [i, raw] of rawLines.entries()) {
    const produkId = uuid(raw?.produkId, `lines.${i}.produkId`)
    const qty = int(raw?.qty, { field: `lines.${i}.qty`, min: 1, max: 1_000_000 })
    const harga = int(raw?.hargaSatuan, { field: `lines.${i}.hargaSatuan`, min: 0, max: RUPIAH_MAKS })
    if (!produkId.ok || !qty.ok || !harga.ok) {
      Object.assign(fields, fieldsOf(produkId, qty, harga))
      continue
    }
    lines.push({ produkId: produkId.value, qty: qty.value, hargaSatuan: harga.value })
  }
  if (Object.keys(fields).length > 0) {
    return { ok: false, error: 'Periksa baris kulakan.', code: 'VALIDASI', fieldErrors: fields }
  }
  if (new Set(lines.map((l) => l.produkId)).size !== lines.length) {
    return { ok: false, error: 'Satu produk muncul lebih dari sekali.', code: 'VALIDASI' }
  }

  try {
    const done = await kulakan({ lines, catatan: catatan.value, idempotencyKey: key.value })
    revalidatePath('/stok')
    revalidatePath('/stok/kulakan')
    revalidatePath('/produk')
    revalidatePath('/kasir')
    revalidatePath('/kas')
    revalidatePath('/')
    return { ok: true, data: done }
  } catch (e) {
    // A resubmitted form is not an error: return the batch it already posted.
    const replay = await findKulakan(key.value).catch(() => null)
    if (replay) return { ok: true, data: replay }
    return fail(e)
  }
}
