'use server'

// Register actions: parse the §3 argument shape, then one module call.
// Prices, totals, tax and `no_struk` are never taken from the request.
import { revalidatePath } from 'next/cache'
import { requireSession } from '@/lib/auth'
import { dbError } from '@/lib/db'
import { RUPIAH_MAKS } from '@/lib/money'
import { searchMembers } from '@/lib/pelanggan'
import {
  createSale as postSale,
  DISKON_TIPE,
  type DiskonTipe,
  type SaleResult,
} from '@/lib/sales-checkout'
import { METODE, type Metode } from '@/lib/receipt'
import { fieldsOf, int, oneOf, text, uuid, type ActionResult } from '@/lib/validate'

export type { ActionResult } from '@/lib/validate'
export type { SaleResult } from '@/lib/sales-checkout'

const fail = (e: unknown): ActionResult<never> => {
  const err = dbError(e)
  return { ok: false, error: err.message, code: err.code, fieldErrors: err.fields }
}

export interface CreateSaleActionInput {
  lines: { produkId: string; qty: number | string }[]
  diskonTipe: DiskonTipe
  diskonInput: number | string
  metode: Metode
  dibayar: number | string
  pelangganId?: string | null
  promoId?: string | null
  catatan?: string
  idempotencyKey: string
}

export async function createSale(input: CreateSaleActionInput): Promise<ActionResult<SaleResult>> {
  await requireSession()

  const metode = oneOf(input?.metode, METODE, 'metode')
  const diskonTipe = oneOf(input?.diskonTipe, DISKON_TIPE, 'diskonTipe')
  const diskonInput = int(input?.diskonInput ?? 0, { field: 'diskonInput', min: 0, max: RUPIAH_MAKS })
  const dibayar = int(input?.dibayar ?? 0, { field: 'dibayar', min: 0, max: RUPIAH_MAKS })
  const key = uuid(input?.idempotencyKey, 'idempotencyKey')
  const catatan = text(input?.catatan ?? '', { field: 'catatan', max: 200, min: 0 })
  const pelangganId = input?.pelangganId ? uuid(input.pelangganId, 'pelangganId') : null
  const promoId = input?.promoId ? uuid(input.promoId, 'promoId') : null

  const raw = Array.isArray(input?.lines) ? input.lines : []
  const lines: { produkId: string; qty: number }[] = []
  const fields: Record<string, string> = {}
  if (raw.length === 0) fields.lines = 'Keranjang kosong.'
  if (raw.length > 200) fields.lines = 'Terlalu banyak baris dalam satu transaksi.'
  for (const [i, line] of raw.slice(0, 200).entries()) {
    const produkId = uuid(line?.produkId, `lines.${i}.produkId`)
    const qty = int(line?.qty, { field: `lines.${i}.qty`, min: 1, max: 1_000_000 })
    if (!produkId.ok) Object.assign(fields, produkId.fields)
    else if (!qty.ok) Object.assign(fields, qty.fields)
    else lines.push({ produkId: produkId.value, qty: qty.value })
  }
  // §9.2: a duplicate product is a client bug, never silently merged.
  if (new Set(lines.map((l) => l.produkId)).size !== lines.length) {
    fields.lines = 'Duplikat produk dalam keranjang.'
  }
  Object.assign(fields, fieldsOf(metode, diskonTipe, diskonInput, dibayar, key, catatan))
  if (pelangganId && !pelangganId.ok) Object.assign(fields, pelangganId.fields)
  if (promoId && !promoId.ok) Object.assign(fields, promoId.fields)
  if (diskonTipe.ok && diskonTipe.value === 'persen' && diskonInput.ok && diskonInput.value > 100) {
    fields.diskonInput = 'Diskon persen maksimal 100.'
  }
  if (Object.keys(fields).length > 0) {
    return { ok: false, error: 'Periksa data transaksi.', code: 'VALIDASI', fieldErrors: fields }
  }
  if (
    !metode.ok ||
    !diskonTipe.ok ||
    !diskonInput.ok ||
    !dibayar.ok ||
    !key.ok ||
    !catatan.ok
  ) {
    return { ok: false, error: 'Periksa data transaksi.', code: 'VALIDASI' }
  }

  try {
    const result = await postSale({
      lines,
      diskonTipe: diskonTipe.value,
      diskonInput: diskonInput.value,
      metode: metode.value,
      dibayar: dibayar.value,
      pelangganId: pelangganId?.ok ? pelangganId.value : null,
      promoId: promoId?.ok ? promoId.value : null,
      catatan: catatan.value,
      idempotencyKey: key.value,
    })
    revalidatePath('/')
    revalidatePath('/kasir')
    revalidatePath('/transaksi')
    revalidatePath('/kas')
    revalidatePath('/produk')
    revalidatePath('/stok')
    return { ok: true, data: result }
  } catch (e) {
    return fail(e)
  }
}

/** Member picker typeahead (design §13.2): server-side, six rows, active only. */
export async function cariMember(
  q: string,
): Promise<{ id: string; nama: string; telepon: string; totalBelanja: string }[]> {
  await requireSession()
  try {
    const rows = await searchMembers(typeof q === 'string' ? q : '', 6)
    return rows.map((r) => ({
      id: r.id,
      nama: r.nama,
      telepon: r.telepon,
      totalBelanja: r.totalBelanja,
    }))
  } catch {
    return []
  }
}
