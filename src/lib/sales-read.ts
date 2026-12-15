// lib/sales-read — the Transaksi list, one detail, and the one receipt read.
//
// Reads only: every amount here is a committed column (frozen HPP, stored
// totals), never recomputed, so the list, the detail and `/struk/[id]` cannot
// disagree with what the register wrote (ticket 06, architecture §2/§9).
// Server-only: imports the DB driver.
import { readBatch, sql } from './db'
import { businessDate } from './date'
import {
  type Metode,
  type ReceiptLine,
  type ReceiptSale,
  type ReceiptSettings,
} from './receipt'

export type SaleStatus = 'selesai' | 'void'

export interface SalesFilter {
  from: string
  to: string
  metode?: Metode
  /** `no_struk` prefix. */
  q?: string
  /** `sales.pelanggan_id`. */
  member?: string
  /** Omitted → all (void included), per ticket 06. */
  status?: SaleStatus
  limit: number
  offset: number
}

export interface SaleListRow {
  id: string
  noStruk: string
  createdAt: string
  jumlahItem: number
  total: number
  metode: Metode
  status: SaleStatus
  pelangganNama: string | null
  kasbonId: string | null
}

export interface SaleDetailLine {
  id: string
  produkId: string
  namaProduk: string
  sku: string
  qty: number
  hargaJual: number
  hargaModal: number
  subtotal: number
}

export interface SaleKasEntry {
  id: string
  tanggal: string
  arah: 'masuk' | 'keluar'
  kategori: string
  nominal: number
  createdAt: string
}

export interface SaleKasbonLink {
  id: string
  nominalAwal: number
  sisa: number
  status: string
}

export interface SaleMember {
  id: string
  nama: string
  telepon: string
}

export interface SaleDetail {
  id: string
  noStruk: string
  tanggal: string
  createdAt: string
  jumlahItem: number
  subtotal: number
  diskonTipe: 'nominal' | 'persen'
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
  kasir: string
  catatan: string
  status: SaleStatus
  voidAlasan: string | null
  voidAt: string | null
  member: SaleMember | null
  lines: SaleDetailLine[]
  /** The `penjualan` kas row this sale posted; null when no money entered. */
  kas: SaleKasEntry | null
  kasbon: SaleKasbonLink | null
}

interface SaleListDbRow {
  id: string
  no_struk: string
  created_at: string | Date
  jumlah_item: number
  total: number
  metode: string
  status: string
  pelanggan_nama: string | null
  kasbon_id: string | null
  total_rows: number
}

interface SaleDetailDbRow {
  id: string
  no_struk: string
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
  kasir: string
  catatan: string
  status: string
  void_alasan: string | null
  void_at: string | Date | null
  pelanggan_id: string | null
  pelanggan_nama: string | null
  pelanggan_telepon: string | null
  lines: {
    id: string
    produk_id: string
    nama_produk: string
    sku: string
    qty: number
    harga_jual: number
    harga_modal: number
    subtotal: number
  }[]
  kas: {
    id: string
    tanggal: string
    arah: string
    kategori: string
    nominal: number
    created_at: string | Date
  } | null
  kasbon: { id: string; nominal_awal: number; sisa: number; status: string } | null
}

interface ReceiptDbRow {
  id: string
  no_struk: string
  tanggal: string | Date
  created_at: string | Date
  kasir: string
  metode: string
  subtotal: number
  diskon: number
  promo_nama: string
  promo_diskon: number
  ppn_persen: number
  ppn_nominal: number
  total: number
  dibayar: number
  kembalian: number
  pelanggan_nama: string | null
  pelanggan_telepon: string | null
  lines: { nama_produk: string; qty: number; harga_jual: number; subtotal: number }[]
}

interface SettingsDbRow {
  nama_toko: string
  alamat: string
  telepon: string
  struk_footer: string
  struk_lebar: string
}

const iso = (v: string | Date | null): string | null =>
  v === null ? null : v instanceof Date ? v.toISOString() : String(v ?? '')

const isoAt = (v: string | Date): string => iso(v) ?? ''

/** Neon returns `date` as `YYYY-MM-DD`; keep that shape for both drivers. */
const tanggalOf = (v: string | Date): string =>
  v instanceof Date ? businessDate(v) : String(v ?? '').slice(0, 10)

const statusOf = (v: string): SaleStatus => (v === 'void' ? 'void' : 'selesai')

/**
 * Newest first, `created_at desc, id`; voided rows stay in place so a corrected
 * sale is still findable by `no_struk` (design §6.4).
 */
export async function listSales(f: SalesFilter): Promise<{ rows: SaleListRow[]; total: number }> {
  const where: string[] = ['s.tanggal between $1::date and $2::date']
  const params: unknown[] = [f.from, f.to]

  if (f.metode) {
    params.push(f.metode)
    where.push(`s.metode = $${params.length}`)
  }
  if (f.status) {
    params.push(f.status)
    where.push(`s.status = $${params.length}`)
  }
  if (f.q?.trim()) {
    params.push(`${f.q.trim()}%`)
    where.push(`s.no_struk ilike $${params.length}`)
  }
  if (f.member) {
    params.push(f.member)
    where.push(`s.pelanggan_id = $${params.length}`)
  }
  params.push(f.limit, f.offset)

  const rows = (await sql.query(
    `select s.id, s.no_struk, s.created_at, s.jumlah_item, s.total, s.metode, s.status,
            p.nama as pelanggan_nama,
            (select k.id from kasbons k where k.sale_id = s.id) as kasbon_id,
            count(*) over() as total_rows
       from sales s
       left join pelanggan p on p.id = s.pelanggan_id
      where ${where.join(' and ')}
      order by s.created_at desc, s.id
      limit $${params.length - 1} offset $${params.length}`,
    params,
  )) as unknown as SaleListDbRow[]

  return {
    rows: rows.map((r) => ({
      id: r.id,
      noStruk: r.no_struk,
      createdAt: isoAt(r.created_at),
      jumlahItem: r.jumlah_item,
      total: r.total,
      metode: r.metode as Metode,
      status: statusOf(r.status),
      pelangganNama: r.pelanggan_nama,
      kasbonId: r.kasbon_id,
    })),
    total: Number(rows[0]?.total_rows ?? 0),
  }
}

/** One sale with its frozen lines, the kas row it posted and any kasbon link. */
export async function getSaleDetail(id: string): Promise<SaleDetail | null> {
  const rows = (await sql.query(
    `select s.*,
            p.nama as pelanggan_nama,
            p.telepon as pelanggan_telepon,
            (select coalesce(json_agg(json_build_object(
                       'id', l.id,
                       'produk_id', l.produk_id,
                       'nama_produk', l.nama_produk,
                       'sku', l.sku,
                       'qty', l.qty,
                       'harga_jual', l.harga_jual,
                       'harga_modal', l.harga_modal,
                       'subtotal', l.subtotal) order by l.id), '[]'::json)
               from sale_lines l where l.sale_id = s.id) as lines,
            (select json_build_object(
                       'id', k.id,
                       'tanggal', k.tanggal::text,
                       'arah', k.arah,
                       'kategori', k.kategori,
                       'nominal', k.nominal,
                       'created_at', k.created_at)
               from kas_entries k
              where k.ref_type = 'penjualan' and k.ref_id = s.id
              order by k.created_at desc
              limit 1) as kas,
            (select json_build_object(
                       'id', kb.id,
                       'nominal_awal', kb.nominal_awal,
                       'sisa', kb.sisa,
                       'status', kb.status)
               from kasbons kb where kb.sale_id = s.id limit 1) as kasbon
       from sales s
       left join pelanggan p on p.id = s.pelanggan_id
      where s.id = $1`,
    [id],
  )) as unknown as SaleDetailDbRow[]

  const r = rows[0]
  if (!r) return null

  return {
    id: r.id,
    noStruk: r.no_struk,
    tanggal: tanggalOf(r.tanggal),
    createdAt: isoAt(r.created_at),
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
    kasir: r.kasir,
    catatan: r.catatan,
    status: statusOf(r.status),
    voidAlasan: r.void_alasan,
    voidAt: iso(r.void_at),
    member:
      r.pelanggan_id && r.pelanggan_nama
        ? { id: r.pelanggan_id, nama: r.pelanggan_nama, telepon: r.pelanggan_telepon ?? '' }
        : null,
    lines: (r.lines ?? []).map((l) => ({
      id: l.id,
      produkId: l.produk_id,
      namaProduk: l.nama_produk,
      sku: l.sku,
      qty: l.qty,
      hargaJual: l.harga_jual,
      hargaModal: l.harga_modal,
      subtotal: l.subtotal,
    })),
    kas: r.kas
      ? {
          id: r.kas.id,
          tanggal: r.kas.tanggal,
          arah: r.kas.arah === 'keluar' ? 'keluar' : 'masuk',
          kategori: r.kas.kategori,
          nominal: r.kas.nominal,
          createdAt: isoAt(r.kas.created_at),
        }
      : null,
    kasbon: r.kasbon
      ? {
          id: r.kasbon.id,
          nominalAwal: r.kasbon.nominal_awal,
          sisa: r.kasbon.sisa,
          status: r.kasbon.status,
        }
      : null,
  }
}

/**
 * The single receipt read: `sales` + `sale_lines` + `app_settings` only, built
 * into `lib/receipt`'s view model so `/struk/[id]`, WhatsApp text and ESC/POS
 * all render the same numbers the register showed.
 */
export async function getReceipt(
  id: string,
): Promise<{ sale: ReceiptSale; settings: ReceiptSettings } | null> {
  const [saleRows, settingsRows] = await readBatch([
    sql.query(
      `select s.id, s.no_struk, s.tanggal::text as tanggal, s.created_at, s.kasir, s.metode,
              s.subtotal, s.diskon, s.promo_nama, s.promo_diskon,
              s.ppn_persen, s.ppn_nominal, s.total, s.dibayar, s.kembalian,
              p.nama as pelanggan_nama,
              p.telepon as pelanggan_telepon,
              (select coalesce(json_agg(json_build_object(
                         'nama_produk', l.nama_produk,
                         'qty', l.qty,
                         'harga_jual', l.harga_jual,
                         'subtotal', l.subtotal) order by l.id), '[]'::json)
                 from sale_lines l where l.sale_id = s.id) as lines
         from sales s
         left join pelanggan p on p.id = s.pelanggan_id
        where s.id = $1`,
      [id],
    ),
    sql`select nama_toko, alamat, telepon, struk_footer, struk_lebar
          from app_settings where id = 'toko'`,
  ])

  const r = (saleRows as unknown as ReceiptDbRow[])[0]
  if (!r) return null
  const s = (settingsRows as unknown as SettingsDbRow[])[0]

  const lines: ReceiptLine[] = (r.lines ?? []).map((l) => ({
    namaProduk: l.nama_produk,
    qty: l.qty,
    hargaJual: l.harga_jual,
    subtotal: l.subtotal,
  }))

  return {
    sale: {
      id: r.id,
      noStruk: r.no_struk,
      tanggal: tanggalOf(r.tanggal),
      createdAt: isoAt(r.created_at),
      kasir: r.kasir,
      metode: r.metode as Metode,
      subtotal: r.subtotal,
      diskon: r.diskon,
      promoNama: r.promo_nama ?? '',
      promoDiskon: r.promo_diskon ?? 0,
      ppnPersen: r.ppn_persen,
      ppnNominal: r.ppn_nominal,
      total: r.total,
      dibayar: r.dibayar,
      kembalian: r.kembalian,
      member: r.pelanggan_nama
        ? { nama: r.pelanggan_nama, telepon: r.pelanggan_telepon ?? '' }
        : null,
      lines,
    },
    settings: {
      namaToko: s?.nama_toko ?? 'Toko Pintar',
      alamat: s?.alamat ?? '',
      telepon: s?.telepon ?? '',
      strukFooter: s?.struk_footer ?? '',
      strukLebar: s?.struk_lebar === '58' ? '58' : '80',
    },
  }
}

/** All sales for one member, newest first, void included (member history page). */
export async function listMemberSales(
  memberId: string,
  limit = 200,
): Promise<SaleListRow[]> {
  const rows = (await sql.query(
    `select s.id, s.no_struk, s.created_at, s.jumlah_item, s.total, s.metode, s.status,
            p.nama as pelanggan_nama,
            (select k.id from kasbons k where k.sale_id = s.id) as kasbon_id
       from sales s
       left join pelanggan p on p.id = s.pelanggan_id
      where s.pelanggan_id = $1
      order by s.created_at desc, s.id
      limit $2`,
    [memberId, limit],
  )) as unknown as SaleListDbRow[]
  return rows.map((r) => ({
    id: r.id,
    noStruk: r.no_struk,
    createdAt: isoAt(r.created_at),
    jumlahItem: r.jumlah_item,
    total: r.total,
    metode: r.metode as Metode,
    status: statusOf(r.status),
    pelangganNama: r.pelanggan_nama,
    kasbonId: r.kasbon_id,
  }))
}

/** Void flag only — the receipt view model carries no status by design. */
export async function getSaleStatus(id: string): Promise<SaleStatus | null> {
  const rows = (await sql.query(`select status from sales where id = $1`, [
    id,
  ])) as unknown as { status: string }[]
  return rows[0] ? statusOf(rows[0].status) : null
}
