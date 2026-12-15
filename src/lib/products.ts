// lib/products — catalog: filterable list, detail, CRUD, categories.
// Stock writes live in lib/stock; here the only stock write is the opening
// `awal` movement on create, in the same batch as the insert (ADR 0003).
import { randomUUID } from 'node:crypto'
import { AppError, dbError, runBatch, sql } from './db'

export interface BundleComponent {
  komponenId: string
  nama: string
  sku: string
  satuan: string
  qty: number
  stok: number
}

export interface ProductRow {
  id: string
  sku: string
  nama: string
  barcode: string
  kategoriId: string | null
  kategoriNama: string | null
  satuan: string
  hargaJual: number
  hargaModal: number
  /** Derived `min(floor(stok/qty))` for bundles; stored cache otherwise. */
  stok: number
  stokMinimum: number
  isBundle: boolean
  komponen: BundleComponent[]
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
  barcode?: string
  kategoriId: string | null
  satuan: string
  hargaJual: number
  hargaModal: number
  stokMinimum: number
  isBundle?: boolean
  komponen?: { komponenId: string; qty: number }[]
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
  barcode: string | null
  kategori_id: string | null
  kategori_nama: string | null
  satuan: string
  harga_jual: number
  harga_modal: number
  stok: number
  stok_minimum: number
  is_bundle: boolean
  komponen: BundleComponent[] | null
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
    barcode: r.barcode ?? '',
    kategoriId: r.kategori_id,
    kategoriNama: r.kategori_nama,
    satuan: r.satuan,
    hargaJual: r.harga_jual,
    hargaModal: r.harga_modal,
    stok: r.stok,
    stokMinimum: r.stok_minimum,
    isBundle: Boolean(r.is_bundle),
    komponen: r.komponen ?? [],
    arsip: r.arsip,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  }
}

/** Bundle stock is derived from components; the stored `p.stok` stays 0. */
const STOK_EXPR = `case when p.is_bundle then
  coalesce((select min(floor(comp.stok::numeric / bi.qty))::int
              from bundle_items bi join products comp on comp.id = bi.komponen_id
             where bi.produk_id = p.id), 0)
  else p.stok end`
const KOMPONEN_EXPR = `coalesce((select json_agg(json_build_object(
      'komponenId', bi.komponen_id, 'nama', comp.nama, 'sku', comp.sku,
      'satuan', comp.satuan, 'qty', bi.qty, 'stok', comp.stok) order by comp.nama, comp.id)
    from bundle_items bi join products comp on comp.id = bi.komponen_id
   where bi.produk_id = p.id), '[]'::json)`
const SELECT_COLS = `p.id, p.sku, p.nama, p.barcode, p.kategori_id, c.nama as kategori_nama,
  p.satuan, p.harga_jual, p.harga_modal, ${STOK_EXPR} as stok, p.stok_minimum,
  p.is_bundle, ${KOMPONEN_EXPR} as komponen, p.arsip, p.created_at, p.updated_at`
const FROM = `from products p left join categories c on c.id = p.kategori_id`

export async function listProducts(
  f: ProductFilter,
): Promise<{ rows: ProductListRow[]; total: number }> {
  const where: string[] = ['p.arsip = $1']
  const params: unknown[] = [f.arsip ?? false]
  if (f.q) {
    params.push(`%${f.q.trim()}%`)
    where.push(`(p.nama ilike $${params.length} or p.sku ilike $${params.length} or p.barcode ilike $${params.length})`)
  }
  if (f.kategoriId) {
    params.push(f.kategoriId)
    where.push(`p.kategori_id = $${params.length}`)
  }
  if (f.lowStock) where.push(`(${STOK_EXPR}) <= p.stok_minimum`)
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
      where p.arsip = false and (p.nama ilike $1 or p.sku ilike $1 or p.barcode ilike $1)
      order by p.nama, p.id
      limit $2`,
    [term, limit],
  )) as unknown as ProductDbRow[]
  return rows.map(toProduct)
}

/** Active non-bundle products that can be picked as bundle components. */
export async function listComponentOptions(): Promise<
  { id: string; nama: string; sku: string; satuan: string; stok: number }[]
> {
  const rows = (await sql.query(
    `select p.id, p.nama, p.sku, p.satuan, p.stok
       from products p
      where p.arsip = false and p.is_bundle = false
      order by p.nama, p.id`,
  )) as unknown as { id: string; nama: string; sku: string; satuan: string; stok: number }[]
  return rows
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
  const barcode = (i.barcode ?? '').trim()
  if (barcode.length > 40) throw new AppError('VALIDASI', 'Barcode maksimal 40 karakter.')
  const isBundle = Boolean(i.isBundle)
  const komponen = isBundle
    ? (i.komponen ?? []).map((k) => ({ komponenId: k.komponenId, qty: Math.trunc(k.qty) }))
    : []
  if (isBundle) {
    if (komponen.length === 0) throw new AppError('BUNDEL_TIDAK_VALID')
    if (new Set(komponen.map((k) => k.komponenId)).size !== komponen.length) {
      throw new AppError('BUNDEL_TIDAK_VALID')
    }
    if (komponen.some((k) => !k.komponenId || !Number.isInteger(k.qty) || k.qty < 1 || k.qty > 1000)) {
      throw new AppError('BUNDEL_TIDAK_VALID')
    }
    if (i.id && komponen.some((k) => k.komponenId === i.id)) {
      throw new AppError('BUNDEL_TIDAK_VALID')
    }
  }
  const ids = komponen.map((k) => k.komponenId)
  const qtys = komponen.map((k) => k.qty)
  const n = komponen.length
  const stokAwal = isBundle ? 0 : (i.stokAwal ?? 0)
  try {
    if (!i.id) {
      const id = randomUUID()
      const inserted = await runBatch([
        sql`insert into products
              (id, sku, nama, barcode, kategori_id, satuan, harga_jual, harga_modal,
               stok, stok_minimum, is_bundle)
            values (${id}, ${sku}, ${i.nama}, ${barcode}, ${i.kategoriId}, ${i.satuan},
                    ${i.hargaJual}, ${i.hargaModal}, ${stokAwal}, ${i.stokMinimum}, ${isBundle})
            returning id`,
        sql`insert into stock_movements
              (id, produk_id, jenis, qty_delta, stok_setelah, ref_type, ref_id, keterangan)
            select ${randomUUID()}, p.id, 'masuk', p.stok, p.stok, 'awal', p.id, 'Stok awal'
              from products p
             where p.id = ${id} and p.stok > 0`,
        sql`insert into bundle_items (produk_id, komponen_id, qty)
            select ${id}, pr.id, g.qty
              from unnest(${ids}::text[], ${qtys}::int[]) as g(komponen_id, qty)
              join products pr
                on pr.id = g.komponen_id
               and not pr.arsip
               and not pr.is_bundle
               and pr.id <> ${id}
             where ${isBundle}`,
        sql`select tp_assert(
              (select count(*) from bundle_items where produk_id = ${id}) = ${n},
              'BUNDEL_TIDAK_VALID')`,
        sql.query('select id from products where id = $1', [id]),
      ])
      const row = inserted[inserted.length - 1][0] as { id?: string } | undefined
      if (!row?.id) throw new AppError('DB_GAGAL')
      return readProduct(row.id)
    }

    const updated = await runBatch([
      sql`select tp_assert(
            exists(select 1 from products where id = ${i.id}), 'PRODUK_TIDAK_VALID')`,
      sql`select tp_assert(
            not ${isBundle} or not exists(
              select 1 from bundle_items bi
                join products par on par.id = bi.produk_id
               where bi.komponen_id = ${i.id} and par.is_bundle),
            'BUNDEL_TIDAK_VALID')`,
      sql`delete from bundle_items where produk_id = ${i.id}`,
      sql`update products
             set sku = ${sku}, nama = ${i.nama}, barcode = ${barcode},
                 kategori_id = ${i.kategoriId}, satuan = ${i.satuan},
                 harga_jual = ${i.hargaJual}, harga_modal = ${i.hargaModal},
                 stok_minimum = ${i.stokMinimum}, is_bundle = ${isBundle}, updated_at = now()
           where id = ${i.id}
           returning id`,
      sql`insert into bundle_items (produk_id, komponen_id, qty)
          select ${i.id}, pr.id, g.qty
            from unnest(${ids}::text[], ${qtys}::int[]) as g(komponen_id, qty)
            join products pr
              on pr.id = g.komponen_id
             and not pr.arsip
             and not pr.is_bundle
             and pr.id <> ${i.id}
           where ${isBundle}`,
      sql`select tp_assert(
            (select count(*) from bundle_items where produk_id = ${i.id}) = ${n},
            'BUNDEL_TIDAK_VALID')`,
      sql.query('select id from products where id = $1', [i.id]),
    ])
    const row = updated[updated.length - 1][0] as { id?: string } | undefined
    if (!row?.id) throw new AppError('PRODUK_TIDAK_VALID')
    return readProduct(row.id)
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
