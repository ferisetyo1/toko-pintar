// lib/products — catalog: filterable list, detail, CRUD, categories.
// Stock writes live in lib/stock; here the only stock write is the opening
// `awal` movement on create, in the same batch as the insert (ADR 0003).
import { randomUUID } from 'node:crypto'
import { AppError, dbError, runBatch, sql } from './db'

export interface ProductRow {
  id: string
  sku: string
  nama: string
  kategoriId: string | null
  kategoriNama: string | null
  satuan: string
  hargaJual: number
  hargaModal: number
  stok: number
  stokMinimum: number
  arsip: boolean
  createdAt: string
  updatedAt: string
}

export type ProductListRow = ProductRow
export type ProductDetail = ProductRow

export interface ProductFilter {
  q?: string
  kategoriId?: string
  lowStock?: boolean
  /** `true` lists archived products; default `false`. */
  arsip?: boolean
  limit: number
  offset: number
}

export interface SaveProductInput {
  id?: string
  sku: string
  nama: string
  kategoriId: string | null
  satuan: string
  hargaJual: number
  hargaModal: number
  stokMinimum: number
  /** Insert only: writes one `masuk`/`awal` movement when > 0. */
  stokAwal?: number
}

export interface CategoryRow {
  id: string
  nama: string
  urutan: number
  jumlahProduk: number
}

interface ProductDbRow {
  id: string
  sku: string
  nama: string
  kategori_id: string | null
  kategori_nama: string | null
  satuan: string
  harga_jual: number
  harga_modal: number
  stok: number
  stok_minimum: number
  arsip: boolean
  created_at: string | Date
  updated_at: string | Date
}

const iso = (v: string | Date): string => (v instanceof Date ? v.toISOString() : String(v ?? ''))

function toProduct(r: ProductDbRow): ProductRow {
  return {
    id: r.id,
    sku: r.sku,
    nama: r.nama,
    kategoriId: r.kategori_id,
    kategoriNama: r.kategori_nama,
    satuan: r.satuan,
    hargaJual: r.harga_jual,
    hargaModal: r.harga_modal,
    stok: r.stok,
    stokMinimum: r.stok_minimum,
    arsip: r.arsip,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  }
}

const SELECT_COLS = `p.id, p.sku, p.nama, p.kategori_id, c.nama as kategori_nama,
  p.satuan, p.harga_jual, p.harga_modal, p.stok, p.stok_minimum, p.arsip,
  p.created_at, p.updated_at`
const FROM = `from products p left join categories c on c.id = p.kategori_id`

export async function listProducts(
  f: ProductFilter,
): Promise<{ rows: ProductListRow[]; total: number }> {
  const where: string[] = ['p.arsip = $1']
  const params: unknown[] = [f.arsip ?? false]
  if (f.q) {
    params.push(`%${f.q.trim()}%`)
    where.push(`(p.nama ilike $${params.length} or p.sku ilike $${params.length})`)
  }
  if (f.kategoriId) {
    params.push(f.kategoriId)
    where.push(`p.kategori_id = $${params.length}`)
  }
  if (f.lowStock) where.push('p.stok <= p.stok_minimum')
  params.push(f.limit, f.offset)
  const rows = (await sql.query(
    `select ${SELECT_COLS}, count(*) over() as total
     ${FROM}
     where ${where.join(' and ')}
     order by p.nama, p.id
     limit $${params.length - 1} offset $${params.length}`,
    params,
  )) as unknown as (ProductDbRow & { total: number })[]
  const total = rows[0]?.total ?? 0
  return { rows: rows.map(toProduct), total }
}

export async function getProduct(id: string): Promise<ProductDetail | null> {
  const rows = (await sql.query(`select ${SELECT_COLS} ${FROM} where p.id = $1`, [
    id,
  ])) as unknown as ProductDbRow[]
  return rows[0] ? toProduct(rows[0]) : null
}

/** Register typeahead: active only, limit 60, no count (architecture §6). */
export async function searchProducts(q: string, limit = 60): Promise<ProductRow[]> {
  const term = `%${q.trim()}%`
  const rows = (await sql.query(
    `select ${SELECT_COLS} ${FROM}
      where p.arsip = false and (p.nama ilike $1 or p.sku ilike $1)
      order by p.nama, p.id
      limit $2`,
    [term, limit],
  )) as unknown as ProductDbRow[]
  return rows.map(toProduct)
}

export async function listCategories(): Promise<CategoryRow[]> {
  const rows = (await sql.query(
    `select c.id, c.nama, c.urutan,
            (select count(*)::int from products p where p.kategori_id = c.id and not p.arsip) as jumlah_produk
       from categories c
      order by c.urutan, c.nama`,
  )) as unknown as { id: string; nama: string; urutan: number; jumlah_produk: number }[]
  return rows.map((r) => ({
    id: r.id,
    nama: r.nama,
    urutan: r.urutan,
    jumlahProduk: r.jumlah_produk,
  }))
}

export async function saveProduct(i: SaveProductInput): Promise<ProductRow> {
  const sku = i.sku.trim().toUpperCase()
  try {
    if (!i.id) {
      const id = randomUUID()
      const [inserted] = await runBatch([
        sql`insert into products (id, sku, nama, kategori_id, satuan, harga_jual, harga_modal, stok, stok_minimum)
            values (${id}, ${sku}, ${i.nama}, ${i.kategoriId}, ${i.satuan},
                    ${i.hargaJual}, ${i.hargaModal}, ${i.stokAwal ?? 0}, ${i.stokMinimum})
            returning *`,
        sql`insert into stock_movements (id, produk_id, jenis, qty_delta, stok_setelah, ref_type, ref_id, keterangan)
            select ${randomUUID()}, p.id, 'masuk', p.stok, p.stok, 'awal', p.id, 'Stok awal'
              from products p
             where p.id = ${id} and p.stok > 0`,
      ])
      if (inserted.length === 0) throw new AppError('DB_GAGAL')
      return readProduct(inserted[0].id as string)
    }

    const [updated] = await runBatch([
      sql`update products
             set sku = ${sku}, nama = ${i.nama}, kategori_id = ${i.kategoriId},
                 satuan = ${i.satuan}, harga_jual = ${i.hargaJual}, harga_modal = ${i.hargaModal},
                 stok_minimum = ${i.stokMinimum}, updated_at = now()
           where id = ${i.id}
           returning id`,
    ])
    if (updated.length === 0) throw new AppError('PRODUK_TIDAK_VALID')
    return readProduct(updated[0].id as string)
  } catch (e) {
    throw dbError(e)
  }
}

async function readProduct(id: string): Promise<ProductRow> {
  const rows = (await sql.query(`select ${SELECT_COLS} ${FROM} where p.id = $1`, [
    id,
  ])) as unknown as ProductDbRow[]
  if (!rows[0]) throw new AppError('PRODUK_TIDAK_VALID')
  return toProduct(rows[0])
}

export async function archiveProduct(id: string): Promise<void> {
  const [rows] = await runBatch([
    sql`update products set arsip = true, updated_at = now()
         where id = ${id} and arsip = false
         returning id`,
  ])
  if (rows.length === 0) throw new AppError('PRODUK_TIDAK_VALID')
}

export async function setProductArchived(id: string, arsip: boolean): Promise<void> {
  const [rows] = await runBatch([
    sql`update products set arsip = ${arsip}, updated_at = now()
         where id = ${id} and arsip <> ${arsip}
         returning id`,
  ])
  if (rows.length === 0) throw new AppError('PRODUK_TIDAK_VALID')
}

export async function saveCategory(i: {
  id?: string
  nama: string
  urutan?: number
}): Promise<CategoryRow> {
  try {
    if (!i.id) {
      const [rows] = await runBatch([
        sql`insert into categories (id, nama, urutan)
            values (${randomUUID()}, ${i.nama},
                    coalesce(${i.urutan ?? null}::int,
                             (select coalesce(max(urutan), 0) + 1 from categories)))
            returning id`,
      ])
      return readCategory(rows[0].id as string)
    }
    const [rows] = await runBatch([
      sql`update categories
             set nama = ${i.nama},
                 urutan = coalesce(${i.urutan ?? null}::int, urutan)
           where id = ${i.id}
           returning id`,
    ])
    if (rows.length === 0) throw new AppError('VALIDASI', 'Kategori tidak ditemukan.')
    return readCategory(i.id)
  } catch (e) {
    throw dbError(e)
  }
}

async function readCategory(id: string): Promise<CategoryRow> {
  const rows = (await sql.query(
    `select c.id, c.nama, c.urutan,
            (select count(*)::int from products p where p.kategori_id = c.id and not p.arsip) as jumlah_produk
       from categories c where c.id = $1`,
    [id],
  )) as unknown as { id: string; nama: string; urutan: number; jumlah_produk: number }[]
  const r = rows[0]
  if (!r) throw new AppError('VALIDASI', 'Kategori tidak ditemukan.')
  return { id: r.id, nama: r.nama, urutan: r.urutan, jumlahProduk: r.jumlah_produk }
}

export async function deleteCategory(id: string): Promise<void> {
  const [rows] = await runBatch([
    sql`with target as (select id from categories where id = ${id}),
             blocked as (select 1 from products p join target t on p.kategori_id = t.id),
             del as (delete from categories
                      where id in (select id from target)
                        and not exists (select 1 from blocked)
                      returning id)
        select (select count(*) from target)::int as ada,
               (select count(*) from del)::int as dihapus`,
  ])
  const r = rows[0] as { ada: number; dihapus: number }
  if (r.ada === 0) throw new AppError('VALIDASI', 'Kategori tidak ditemukan.')
  if (r.dihapus === 0) throw new AppError('KATEGORI_TIDAK_KOSONG')
}

export async function reorderCategories(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  await runBatch([
    sql`update categories c
           set urutan = v.ord
          from unnest(${ids}::text[]) with ordinality as v(id, ord)
         where c.id = v.id`,
  ])
}

/** Stock valuation lives with the ledger; re-exported here per architecture §9.3. */
export { nilaiStok } from './stock'
