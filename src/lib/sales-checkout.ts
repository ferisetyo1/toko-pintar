// lib/sales-checkout — the register's post: one batch, seven statements, one
// round trip (architecture §4.1, adjusted by the §9 amendment).
//
// Server-only: prices, totals, tax and `no_struk` are computed in SQL, never
// taken from the client. A rejected batch raises (tp_assert → P0001 app:<KODE>)
// so the sale, the lines, the counter and the stock update roll back together.
import { randomUUID } from 'node:crypto'
import { businessDate, dateCompact } from './date'
import { AppError, dbError, isDbError, readBatch, runBatch, sql } from './db'
import type { Metode, ReceiptSale } from './receipt'

export const DISKON_TIPE = ['nominal', 'persen'] as const
export type DiskonTipe = (typeof DISKON_TIPE)[number]

export interface SaleLineInput {
  produkId: string
  qty: number
}

export interface CreateSaleInput {
  /** Merged by `produkId`; duplicates are rejected, never merged here (§9.2). */
  lines: SaleLineInput[]
  diskonTipe: DiskonTipe
  /** Rupiah, or percent 0–100 — converted to rupiah once, in SQL. */
  diskonInput: number
  metode: Metode
  dibayar: number
  pelangganId?: string | null
  promoId?: string | null
  catatan?: string
  idempotencyKey: string
}

export interface SaleRow {
  id: string
  noStruk: string
  idempotencyKey: string
  tanggal: string
  createdAt: string
  jumlahItem: number
  subtotal: number
  diskonTipe: DiskonTipe
  diskonInput: number
  diskon: number
  promoId: string | null
  promoNama: string
  promoDiskon: number
  ppnPersen: number
  ppnNominal: number
  total: number
  metode: Metode
  dibayar: number
  kembalian: number
  pelangganId: string | null
  kasir: string
  catatan: string
  status: 'selesai' | 'void'
}

export interface SaleLineRow {
  id: string
  saleId: string
  produkId: string
  namaProduk: string
  sku: string
  qty: number
  hargaJual: number
  hargaModal: number
  subtotal: number
}

export interface SaleResult {
  sale: SaleRow
  lines: SaleLineRow[]
}

export interface SaleTotalsInput {
  subtotal: number
  diskonTipe: DiskonTipe
  diskonInput: number
  ppnAktif: boolean
  ppnPersen: number
  /** Promo discount (rupiah), computed before tax from `subtotal - diskon`. */
  promoDiskon?: number
}

export interface SaleTotals {
  subtotal: number
  diskon: number
  promoDiskon: number
  ppnNominal: number
  total: number
}

/**
 * Pure arithmetic seam: the client's preview and the test that SQL agrees with
 * this (`tests/db/checkout.test.ts`). Rejects — never clamps — a discount above
 * the subtotal (§9.2), which the DB `sales_diskon_check` also refuses.
 */
export function computeSaleTotals(i: SaleTotalsInput): SaleTotals {
  const subtotal = Math.trunc(i.subtotal)
  if (!Number.isFinite(subtotal) || subtotal < 0) throw new AppError('VALIDASI', 'Subtotal tidak valid.')
  const input = Math.trunc(i.diskonInput)
  if (!Number.isFinite(input) || input < 0) throw new AppError('VALIDASI', 'Diskon tidak valid.')
  const diskon =
    i.diskonTipe === 'persen' ? Math.round((subtotal * input) / 100) : input
  if (diskon > subtotal) throw new AppError('DISKON_TERLALU_BESAR')
  const promoDiskon = Math.trunc(i.promoDiskon ?? 0)
  if (!Number.isFinite(promoDiskon) || promoDiskon < 0) {
    throw new AppError('PROMO_TIDAK_BERLAKU')
  }
  if (diskon + promoDiskon > subtotal) throw new AppError('PROMO_TIDAK_BERLAKU')
  const dasar = subtotal - diskon - promoDiskon
  const ppnNominal =
    i.ppnAktif && i.ppnPersen > 0 ? Math.round((dasar * i.ppnPersen) / 100) : 0
  return { subtotal, diskon, promoDiskon, ppnNominal, total: dasar + ppnNominal }
}

/** Tunai tender minus total; negative means short (the caller blocks submit). */
export function computeKembalian(total: number, dibayar: number): number {
  return Math.trunc(dibayar) - Math.trunc(total)
}

interface SaleDbRow {
  id: string
  no_struk: string
  idempotency_key: string
  tanggal: string | Date
  created_at: string | Date
  jumlah_item: number
  subtotal: number
  diskon_tipe: string
  diskon_input: number
  diskon: number
  promo_id: string | null
  promo_nama: string
  promo_diskon: number
  ppn_persen: number
  ppn_nominal: number
  total: number
  metode: string
  dibayar: number
  kembalian: number
  pelanggan_id: string | null
  kasir: string
  catatan: string
  status: string
}

interface SaleLineDbRow {
  id: string
  sale_id: string
  produk_id: string
  nama_produk: string
  sku: string
  qty: number
  harga_jual: number
  harga_modal: number
  subtotal: number
}

/** Neon returns `date` as `YYYY-MM-DD`; keep that shape for both drivers. */
const tanggalOf = (v: string | Date): string =>
  v instanceof Date ? businessDate(v) : String(v ?? '').slice(0, 10)

const iso = (v: string | Date): string => (v instanceof Date ? v.toISOString() : String(v ?? ''))

function toSale(r: SaleDbRow): SaleRow {
  return {
    id: r.id,
    noStruk: r.no_struk,
    idempotencyKey: r.idempotency_key,
    tanggal: tanggalOf(r.tanggal),
    createdAt: iso(r.created_at),
    jumlahItem: r.jumlah_item,
    subtotal: r.subtotal,
    diskonTipe: r.diskon_tipe === 'persen' ? 'persen' : 'nominal',
    diskonInput: r.diskon_input,
    diskon: r.diskon,
    promoId: r.promo_id ?? null,
    promoNama: r.promo_nama ?? '',
    promoDiskon: r.promo_diskon ?? 0,
    ppnPersen: r.ppn_persen,
    ppnNominal: r.ppn_nominal,
    total: r.total,
    metode: r.metode as Metode,
    dibayar: r.dibayar,
    kembalian: r.kembalian,
    pelangganId: r.pelanggan_id,
    kasir: r.kasir,
    catatan: r.catatan,
    status: r.status === 'void' ? 'void' : 'selesai',
  }
}

function toLine(r: SaleLineDbRow): SaleLineRow {
  return {
    id: r.id,
    saleId: r.sale_id,
    produkId: r.produk_id,
    namaProduk: r.nama_produk,
    sku: r.sku,
    qty: r.qty,
    hargaJual: r.harga_jual,
    hargaModal: r.harga_modal,
    subtotal: r.subtotal,
  }
}

/** The receipt view model `createSale` already returns — no second read needed. */
export function toReceiptSale(sale: SaleRow, lines: SaleLineRow[]): ReceiptSale {
  return {
    id: sale.id,
    noStruk: sale.noStruk,
    tanggal: sale.tanggal,
    createdAt: sale.createdAt,
    kasir: sale.kasir,
    metode: sale.metode,
    subtotal: sale.subtotal,
    diskon: sale.diskon,
    promoNama: sale.promoNama,
    promoDiskon: sale.promoDiskon,
    ppnPersen: sale.ppnPersen,
    ppnNominal: sale.ppnNominal,
    total: sale.total,
    dibayar: sale.dibayar,
    kembalian: sale.kembalian,
    lines: lines.map((l) => ({
      namaProduk: l.namaProduk,
      qty: l.qty,
      hargaJual: l.hargaJual,
      subtotal: l.subtotal,
    })),
  }
}

/**
 * Idempotency replay (§9.2): the sale already committed with this key. One
 * read of two statements, so the receipt and the stored rows cannot disagree.
 */
export async function getSaleByKey(idempotencyKey: string): Promise<SaleResult | null> {
  const [sales, lines] = await readBatch([
    sql`select * from sales where idempotency_key = ${idempotencyKey}`,
    sql`select * from sale_lines where sale_id = (select id from sales where idempotency_key = ${idempotencyKey})`,
  ])
  const sale = (sales as unknown as SaleDbRow[])[0]
  if (!sale) return null
  return {
    sale: toSale(sale),
    lines: (lines as unknown as SaleLineDbRow[]).map(toLine),
  }
}

/** Reference to keep `SaleResult` and the receipt mapper in sync for callers. */
export type { ReceiptSale }

/**
 * S1–S7 in one transaction. Kas rules follow §9.1: `tunai` posts the total kept,
 * `kasbon` posts only the DP, every other method posts nothing.
 */
export async function createSale(i: CreateSaleInput): Promise<SaleResult> {
  const lines = i.lines
  if (lines.length === 0) throw new AppError('VALIDASI', 'Keranjang kosong.')

  const produkIds = lines.map((l) => l.produkId)
  if (new Set(produkIds).size !== produkIds.length) {
    throw new AppError('VALIDASI', 'Duplikat produk dalam keranjang.')
  }
  const qtys = lines.map((l) => l.qty)
  if (qtys.some((q) => !Number.isInteger(q) || q <= 0)) {
    throw new AppError('VALIDASI', 'Jumlah barang tidak valid.')
  }

  const saleId = randomUUID()
  const lineIds = lines.map(() => randomUUID())
  const kasId = randomUUID()
  const kasbonId = randomUUID()
  const tanggal = businessDate()
  const tanggalCompact = dateCompact(tanggal)
  const pelangganId = i.pelangganId ?? null
  const promoId = i.promoId ?? null
  const catatan = i.catatan ?? ''
  const n = lines.length

  try {
    const [saleRows, lineRows] = await runBatch([
      // S1 — sale row: counter, prices, manual discount, promo and totals in SQL.
      sql`with v as (
            select * from unnest(${produkIds}::text[], ${qtys}::int[]) as t(produk_id, qty)
          ), p as (
            select v.produk_id, v.qty, pr.nama, pr.sku, pr.harga_jual, pr.harga_modal
              from v join products pr on pr.id = v.produk_id and not pr.arsip
          ), t as (
            select coalesce(sum(harga_jual * qty), 0)::int as subtotal,
                   coalesce(sum(qty), 0)::int as jumlah_item
              from p
          ), d as (
            select subtotal, jumlah_item,
                   case when ${i.diskonTipe}::text = 'persen'
                        then round(subtotal * ${i.diskonInput} / 100.0)::int
                        else ${i.diskonInput} end as diskon
              from t
          ), tax as (
            select coalesce(max(ppn_persen), 0) as ppn_persen
              from app_settings where id = 'toko' and ppn_aktif
          ), pr as (
            select id, nama, tipe, nilai, minimal_belanja, khusus_member,
                   aktif, mulai, selesai
              from promos where id = ${promoId}::text
          ), base as (
            select d.subtotal, d.jumlah_item, d.diskon, tax.ppn_persen,
                   greatest(d.subtotal - d.diskon, 0) as dasar,
                   (${promoId}::text is not null) as promo_diminta,
                   pr.id as promo_id, pr.nama as promo_nama, pr.tipe, pr.nilai,
                   pr.minimal_belanja, pr.khusus_member, pr.aktif, pr.mulai, pr.selesai
              from d cross join tax left join pr on true
          ), valid as (
            select b.*,
                   case when not b.promo_diminta then true
                        when b.promo_id is null then false
                        when b.aktif
                         and ${tanggal}::date between b.mulai and b.selesai
                         and (not b.khusus_member or ${pelangganId}::text is not null)
                         and b.minimal_belanja <= b.subtotal - b.diskon
                        then true else false end as promo_ok
              from base b
          ), calc as (
            select v.*,
                   case when not v.promo_ok or v.promo_id is null then 0
                        when v.tipe = 'persen' then round(v.dasar * v.nilai / 100.0)::int
                        else least(v.nilai, v.dasar) end as promo_diskon
              from valid v
          ), guard as (
            select tp_assert(bool_and(promo_ok), 'PROMO_TIDAK_BERLAKU') as ok from calc
          ), tot as (
            select c.subtotal, c.jumlah_item, c.diskon, c.promo_id,
                   coalesce(c.promo_nama, '') as promo_nama, c.promo_diskon,
                   c.ppn_persen,
                   case when c.ppn_persen > 0
                        then round((c.subtotal - c.diskon - c.promo_diskon) * c.ppn_persen / 100.0)::int
                        else 0 end as ppn_nominal
              from calc c
          ), c as (
            insert into doc_counters (kunci, nilai) values ('struk:' || ${tanggal}, 1)
            on conflict (kunci) do update set nilai = doc_counters.nilai + 1
            returning nilai
          )
          insert into sales (id, no_struk, idempotency_key, tanggal, jumlah_item, subtotal,
                             diskon_tipe, diskon_input, diskon, promo_id, promo_nama, promo_diskon,
                             ppn_persen, ppn_nominal, total,
                             metode, dibayar, kembalian, pelanggan_id, kasir, catatan)
          select ${saleId},
                 'TP-' || ${tanggalCompact} || '-' || lpad(c.nilai::text, 4, '0'),
                 ${i.idempotencyKey}, ${tanggal}::date, tot.jumlah_item,
                 tot.subtotal, ${i.diskonTipe}::text, ${i.diskonInput}, tot.diskon,
                 tot.promo_id, tot.promo_nama, tot.promo_diskon,
                 tot.ppn_persen, tot.ppn_nominal,
                 tot.subtotal - tot.diskon - tot.promo_diskon + tot.ppn_nominal,
                 ${i.metode}::text,
                 case ${i.metode}::text
                   when 'tunai' then ${i.dibayar}
                   when 'kasbon' then ${i.dibayar}
                   else tot.subtotal - tot.diskon - tot.promo_diskon + tot.ppn_nominal
                 end,
                 case ${i.metode}::text
                   when 'tunai' then ${i.dibayar} - (tot.subtotal - tot.diskon - tot.promo_diskon + tot.ppn_nominal)
                   else 0
                 end,
                 ${pelangganId}::text,
                 coalesce((select kasir_nama from app_settings where id = 'toko'), 'pemilik'),
                 ${catatan}
            from tot, c, guard
          returning *`,

      // S2 — lines, prices re-read from products (frozen HPP).
      sql`insert into sale_lines (id, sale_id, produk_id, nama_produk, sku, qty,
                                  harga_jual, harga_modal, subtotal)
          select g.id, ${saleId}, pr.id, pr.nama, pr.sku, g.qty,
                 pr.harga_jual, pr.harga_modal, pr.harga_jual * g.qty
            from unnest(${lineIds}::text[], ${produkIds}::text[], ${qtys}::int[])
                 as g(id, produk_id, qty)
            join products pr on pr.id = g.produk_id
            join sales s on s.id = ${saleId}
           where not pr.arsip
          returning *`,

      // S3 — guarded stock decrement per component; bundles expand to components.
      sql`with v as (
            select * from unnest(${produkIds}::text[], ${qtys}::int[]) as t(produk_id, qty)
          ), req as (
            select pr.id as komponen_id, v.qty
              from v join products pr on pr.id = v.produk_id and not pr.arsip and not pr.is_bundle
            union all
            select bi.komponen_id, (v.qty * bi.qty)::int
              from v join products pr on pr.id = v.produk_id and not pr.arsip and pr.is_bundle
                     join bundle_items bi on bi.produk_id = pr.id
          ), agg as (
            select komponen_id, sum(qty)::int as qty from req group by komponen_id
          ), ord as (
            select komponen_id, qty, row_number() over (order by komponen_id)::int as ord from agg
          ), upd as (
            update products p
               set stok = p.stok - o.qty, updated_at = now()
              from ord o
             where p.id = o.komponen_id
               and (p.stok >= o.qty
                    or coalesce((select izinkan_stok_minus from app_settings where id = 'toko'), false))
            returning p.id, p.stok, o.qty, o.ord
          ), mov as (
            insert into stock_movements
              (id, produk_id, jenis, qty_delta, stok_setelah, ref_type, ref_id, keterangan)
            select gen_random_uuid()::text, upd.id, 'keluar', -upd.qty, upd.stok,
                   'penjualan', ${saleId}, ''
              from upd
            returning 1
          )
          select count(*)::int as terjual from upd`,

      // S4 — every requested component got its movement, or the batch rolls back.
      sql`select tp_assert(
            (select count(*) from stock_movements
              where ref_type = 'penjualan' and ref_id = ${saleId}) =
            (select count(distinct komponen_id) from (
               select pr.id as komponen_id
                 from unnest(${produkIds}::text[], ${qtys}::int[]) as t(produk_id, qty)
                 join products pr on pr.id = t.produk_id and not pr.arsip and not pr.is_bundle
               union all
               select bi.komponen_id
                 from unnest(${produkIds}::text[], ${qtys}::int[]) as t(produk_id, qty)
                 join products pr on pr.id = t.produk_id and not pr.arsip and pr.is_bundle
                 join bundle_items bi on bi.produk_id = pr.id
             ) x),
            'STOK_KURANG')`,

      // S5 — stored totals agree with the frozen lines (interleaving detector).
      sql`select tp_assert(
            (select count(*) from sale_lines where sale_id = ${saleId}) = ${n}
            and (select subtotal from sales where id = ${saleId})
                = (select coalesce(sum(subtotal), 0) from sale_lines where sale_id = ${saleId})
            and (select jumlah_item from sales where id = ${saleId})
                = (select coalesce(sum(qty), 0) from sale_lines where sale_id = ${saleId})
            and (select total from sales where id = ${saleId})
                = (select subtotal - diskon - promo_diskon + ppn_nominal from sales where id = ${saleId})
            and (select diskon + promo_diskon from sales where id = ${saleId})
                <= (select subtotal from sales where id = ${saleId}),
            'TOTAL_BERUBAH')`,

      // S6 — cash drawer only: tunai posts the total kept, kasbon posts the DP,
      // qris/transfer/debit post nothing (§9.1).
      sql`insert into kas_entries (id, tanggal, arah, kategori, nominal, ref_type, ref_id, keterangan)
          select ${kasId}, s.tanggal, 'masuk', 'penjualan',
                 case when s.metode = 'tunai' then s.total else s.dibayar end,
                 'penjualan', s.id, 'Penjualan ' || s.no_struk
            from sales s
           where s.id = ${saleId}
             and s.status = 'selesai'
             and ((s.metode = 'tunai' and s.total > 0)
                  or (s.metode = 'kasbon' and s.dibayar > 0))`,

      // S7 — the debt a Kasbon sale creates, same member as the sale.
      sql`insert into kasbons (id, pelanggan_id, sale_id, nominal_awal, sisa, status, keterangan)
          select ${kasbonId}, s.pelanggan_id, s.id, s.total, s.total - s.dibayar, 'aktif',
                 'Kasbon ' || s.no_struk
            from sales s
           where s.id = ${saleId} and s.metode = 'kasbon' and s.total > s.dibayar`,
    ])

    const sale = (saleRows as unknown as SaleDbRow[]).map(toSale)[0]
    if (!sale) throw new AppError('DB_GAGAL')
    return { sale, lines: (lineRows as unknown as SaleLineDbRow[]).map(toLine) }
  } catch (e) {
    // A replay hits the unique key of the committed sale: return that sale, not
    // a second post. `no_struk` collisions are a different bug and surface.
    if (isDbError(e, '23505', 'sales_idempotency_key_key')) {
      const replay = await getSaleByKey(i.idempotencyKey)
      if (replay) return replay
    }
    throw dbError(e)
  }
}
