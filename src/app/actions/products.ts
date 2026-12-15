'use server'

// Catalog actions. Prices and stock live in SQL; this layer only parses.
import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { dbError } from '@/lib/db'
import { RUPIAH_MAKS } from '@/lib/money'
import {
  archiveProduct as archive,
  deleteCategory as removeCategory,
  reorderCategories as reorder,
  saveCategory as persistCategory,
  saveProduct as persistProduct,
  setProductArchived as setArchived,
  type CategoryRow,
  type ProductRow,
} from '@/lib/products'
import {
  fieldsOf,
  int,
  text,
  uuid,
  type ActionResult,
  type Parsed,
} from '@/lib/validate'

export type { ActionResult } from '@/lib/validate'

const fail = (e: unknown): ActionResult<never> => {
  const err = dbError(e)
  return { ok: false, error: err.message, code: err.code, fieldErrors: err.fields }
}

const rupiah = (v: unknown, field: string): Parsed<number> =>
  int(v, { field, min: 0, max: RUPIAH_MAKS })

export async function saveProduct(input: {
  id?: string
  sku: string
  nama: string
  barcode?: string
  kategoriId: string | null
  satuan: string
  hargaJual: number | string
  hargaModal: number | string
  stokMinimum: number | string
  isBundle?: boolean
  komponen?: { komponenId: string; qty: number | string }[]
  stokAwal?: number | string
}): Promise<ActionResult<ProductRow>> {
  const guard = await requireRole('pemilik', 'admin')
  if (!guard.ok) return guard

  const id = input?.id ? uuid(input.id, 'id') : null
  const sku = text(input?.sku, { field: 'sku', max: 20 })
  const nama = text(input?.nama, { field: 'nama', max: 120 })
  const barcode = text(input?.barcode ?? '', { field: 'barcode', max: 40, min: 0 })
  const satuan = text(input?.satuan, { field: 'satuan', max: 20 })
  const kategoriId = input?.kategoriId ? uuid(input.kategoriId, 'kategoriId') : null
  const hargaJual = rupiah(input?.hargaJual, 'hargaJual')
  const hargaModal = rupiah(input?.hargaModal, 'hargaModal')
  const stokMinimum = int(input?.stokMinimum, { field: 'stokMinimum', min: 0, max: 1_000_000 })
  const isBundle = Boolean(input?.isBundle)
  const rawKomponen = Array.isArray(input?.komponen) ? input.komponen : []
  const komponen: { komponenId: string; qty: number }[] = []
  let komponenError: string | null = null
  for (const [i, raw] of rawKomponen.slice(0, 100).entries()) {
    const kid = uuid(raw?.komponenId, `komponen.${i}.komponenId`)
    const qty = int(raw?.qty, { field: `komponen.${i}.qty`, min: 1, max: 1000 })
    if (!kid.ok || !qty.ok) {
      komponenError = 'Pilih komponen dan qty 1–1000.'
      continue
    }
    komponen.push({ komponenId: kid.value, qty: qty.value })
  }
  const stokAwal =
    input?.stokAwal === undefined || input.stokAwal === '' || input.stokAwal === null
      ? null
      : int(input.stokAwal, { field: 'stokAwal', min: 0, max: 1_000_000 })

  const checked = [sku, nama, barcode, satuan, hargaJual, hargaModal, stokMinimum, ...(id ? [id] : []), ...(kategoriId ? [kategoriId] : []), ...(stokAwal ? [stokAwal] : [])]
  if (checked.some((r) => !r.ok) || (hargaModal.ok && hargaJual.ok && hargaModal.value > hargaJual.value)) {
    const fields = fieldsOf(...checked)
    if (hargaModal.ok && hargaJual.ok && hargaModal.value > hargaJual.value) {
      fields.hargaModal = 'Harga modal melebihi harga jual.'
    }
    return { ok: false, error: 'Periksa isian produk.', code: 'VALIDASI', fieldErrors: fields }
  }
  if (!sku.ok || !nama.ok || !barcode.ok || !satuan.ok || !hargaJual.ok || !hargaModal.ok || !stokMinimum.ok) {
    return { ok: false, error: 'Periksa isian produk.', code: 'VALIDASI' }
  }
  if (komponenError) {
    return { ok: false, error: 'Periksa komponen bundel.', code: 'VALIDASI', fieldErrors: { komponen: komponenError } }
  }
  if (isBundle && komponen.length === 0) {
    return { ok: false, error: 'Bundel butuh minimal satu komponen.', code: 'BUNDEL_TIDAK_VALID', fieldErrors: { komponen: 'Tambah minimal satu komponen.' } }
  }
  if (isBundle && new Set(komponen.map((k) => k.komponenId)).size !== komponen.length) {
    return { ok: false, error: 'Komponen bundel tidak boleh duplikat.', code: 'BUNDEL_TIDAK_VALID', fieldErrors: { komponen: 'Komponen duplikat.' } }
  }

  try {
    const row = await persistProduct({
      id: id?.ok ? id.value : undefined,
      sku: sku.value,
      nama: nama.value,
      barcode: barcode.value,
      kategoriId: kategoriId?.ok ? kategoriId.value : null,
      satuan: satuan.value,
      hargaJual: hargaJual.value,
      hargaModal: hargaModal.value,
      stokMinimum: stokMinimum.value,
      isBundle,
      komponen,
      stokAwal: stokAwal?.ok ? stokAwal.value : undefined,
    })
    revalidatePath('/produk')
    revalidatePath('/kasir')
    revalidatePath('/')
    return { ok: true, data: row }
  } catch (e) {
    return fail(e)
  }
}

export async function archiveProduct(input: { id: string }): Promise<ActionResult<null>> {
  const guard = await requireRole('pemilik', 'admin')
  if (!guard.ok) return guard
  const id = uuid(input?.id, 'id')
  if (!id.ok) return { ok: false, error: 'Produk tidak valid.', code: 'VALIDASI', fieldErrors: id.fields }
  try {
    await archive(id.value)
    revalidatePath('/produk')
    revalidatePath('/kasir')
    return { ok: true, data: null }
  } catch (e) {
    return fail(e)
  }
}

/** Undo `archiveProduct` (restore from the arsip view). */
export async function unarchiveProduct(input: { id: string }): Promise<ActionResult<null>> {
  const guard = await requireRole('pemilik', 'admin')
  if (!guard.ok) return guard
  const id = uuid(input?.id, 'id')
  if (!id.ok) return { ok: false, error: 'Produk tidak valid.', code: 'VALIDASI', fieldErrors: id.fields }
  try {
    await setArchived(id.value, false)
    revalidatePath('/produk')
    revalidatePath('/kasir')
    return { ok: true, data: null }
  } catch (e) {
    return fail(e)
  }
}

export async function saveCategory(input: {
  id?: string
  nama: string
  urutan?: number | string
}): Promise<ActionResult<CategoryRow>> {
  const guard = await requireRole('pemilik', 'admin')
  if (!guard.ok) return guard
  const id = input?.id ? uuid(input.id, 'id') : null
  const nama = text(input?.nama, { field: 'nama', max: 60 })
  const urutan =
    input?.urutan === undefined || input.urutan === '' ? null : int(input.urutan, { field: 'urutan', min: 0, max: 9_999 })
  if (!nama.ok || (id && !id.ok) || (urutan && !urutan.ok)) {
    return {
      ok: false,
      error: 'Periksa isian kategori.',
      code: 'VALIDASI',
      fieldErrors: fieldsOf(nama, ...(id ? [id] : []), ...(urutan ? [urutan] : [])),
    }
  }
  if (!nama.ok) return { ok: false, error: 'Nama kategori wajib diisi.', code: 'VALIDASI' }
  try {
    const row = await persistCategory({
      id: id?.ok ? id.value : undefined,
      nama: nama.value,
      urutan: urutan?.ok ? urutan.value : undefined,
    })
    revalidatePath('/produk')
    revalidatePath('/kasir')
    return { ok: true, data: row }
  } catch (e) {
    return fail(e)
  }
}

export async function deleteCategory(input: { id: string }): Promise<ActionResult<null>> {
  const guard = await requireRole('pemilik', 'admin')
  if (!guard.ok) return guard
  const id = uuid(input?.id, 'id')
  if (!id.ok) return { ok: false, error: 'Kategori tidak valid.', code: 'VALIDASI', fieldErrors: id.fields }
  try {
    await removeCategory(id.value)
    revalidatePath('/produk')
    revalidatePath('/kasir')
    return { ok: true, data: null }
  } catch (e) {
    return fail(e)
  }
}

export async function reorderCategories(input: { ids: string[] }): Promise<ActionResult<null>> {
  const guard = await requireRole('pemilik', 'admin')
  if (!guard.ok) return guard
  const raw = Array.isArray(input?.ids) ? input.ids : []
  const ids: string[] = []
  for (const [i, value] of raw.entries()) {
    const id = uuid(value, `ids.${i}`)
    if (!id.ok) return { ok: false, error: 'Urutan kategori tidak valid.', code: 'VALIDASI', fieldErrors: id.fields }
    ids.push(id.value)
  }
  try {
    await reorder(ids)
    revalidatePath('/produk')
    revalidatePath('/kasir')
    return { ok: true, data: null }
  } catch (e) {
    return fail(e)
  }
}
