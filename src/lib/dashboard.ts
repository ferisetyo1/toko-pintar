// lib/dashboard — the dashboard's read model in one `readBatch` (architecture
// §6 `/`): today's totals, the 7-day series, low stock, the drawer balance,
// recent sales and outstanding kasbon, read from one snapshot so the numbers
// cannot disagree (story 74).
//
// Convention: every SUM is `::bigint` and crosses this boundary as a string;
// counts stay numbers. Parse once at the UI boundary, never per component.
//
// The kas figure is the **drawer** (SUM(kas_entries), architecture §9.1), not
// revenue. The SQL is kept here on purpose while ticket 07 owns `lib/kas.ts`,
// so the two tickets stay parallel-safe; it is the same expression, one number.
import { readBatch, sql } from './db'
import { businessDate } from './date'

export interface DashboardSale {
  id: string
  noStruk: string
  /** timestamptz, ISO — format at the UI boundary (Asia/Jakarta). */
  createdAt: string
  jumlahItem: number
  total: string
  metode: string
  status: 'selesai' | 'void'
  /** Member name, null for a walk-in sale. */
  member: string | null
}

export interface DashboardLowStock {
  id: string
  nama: string
  stok: number
  stokMinimum: number
}

export interface DashboardDay {
  /** `YYYY-MM-DD` */
  tanggal: string
  omzet: string
}

export interface Dashboard {
  /** Business date the figures belong to (`YYYY-MM-DD`, Asia/Jakarta). */
  tanggal: string
  omzet: string
  omzetKemarin: string
  trxSelesai: number
  trxVoid: number
  /** `(subtotal - diskon) - Σ qty × harga_modal` over `selesai`. */
  laba: string
  /** Drawer cash: SUM(kas_entries) — the `/kas` and `/laporan` figure. */
  kasSaldo: string
  kasbonSisa: string
  kasbonAktif: number
  /** Worst first (lowest stock/minimum ratio), max 5. */
  stokRendah: DashboardLowStock[]
  /** Today's last six sales, newest first (void included, pointed at by status). */
  terakhir: DashboardSale[]
  /** Seven buckets ending today, zero days included, oldest first. */
  omzet7Hari: DashboardDay[]
}

interface HariRow {
  omzet: string
  omzet_kemarin: string
  trx_selesai: number
  trx_void: number
  laba: string
}

interface SeriRow {
  tanggal: string
  omzet: string
}

interface StokRow {
  id: string
  nama: string
  stok: number
  stok_minimum: number
}

interface KasRow {
  saldo: string
}

interface SaleRow {
  id: string
  no_struk: string
  created_at: string | Date
  jumlah_item: number
  total: number
  metode: string
  status: 'selesai' | 'void'
  member: string | null
}

interface KasbonRow {
  sisa: string
  aktif: number
}

const iso = (v: string | Date): string => (v instanceof Date ? v.toISOString() : String(v))

export async function getDashboard(): Promise<Dashboard> {
  const tanggal = businessDate()

  const [hari, seri, stok, kas, trx, kasbon] = (await readBatch([
    // 1 — today: omzet, transaction count (selesai + void), laba, and yesterday
    //     for the delta. `laba = Σ total − Σ qty × harga_modal` (frozen HPP),
    //     the same definition `/laporan` uses (spec "HPP"), so both screens
    //     agree on a PPN-enabled day.
    sql`with t as (
          select coalesce(sum(total) filter (where status = 'selesai'), 0)::bigint as omzet,
                 count(*) filter (where status = 'selesai')::int as trx_selesai,
                 count(*) filter (where status = 'void')::int as trx_void,
                 coalesce(sum(total) filter (where status = 'selesai'), 0)::bigint
                   - coalesce((
                       select sum(l.qty * l.harga_modal)
                         from sale_lines l
                         join sales s2 on s2.id = l.sale_id
                        where s2.tanggal = ${tanggal}::date and s2.status = 'selesai'
                     ), 0)::bigint as laba
            from sales
           where tanggal = ${tanggal}::date
        ), y as (
          select coalesce(sum(total), 0)::bigint as omzet
            from sales
           where tanggal = ${tanggal}::date - 1 and status = 'selesai'
        )
        select t.omzet, y.omzet as omzet_kemarin, t.trx_selesai, t.trx_void, t.laba
          from t, y`,

    // 2 — seven business-date buckets ending today, zero days included.
    sql`select to_char(d, 'YYYY-MM-DD') as tanggal,
               coalesce(sum(s.total), 0)::bigint as omzet
          from generate_series(${tanggal}::date - 6, ${tanggal}::date, interval '1 day') as d
          left join sales s on s.tanggal = d::date and s.status = 'selesai'
         group by d
         order by d`,

    // 3 — low stock: at or below minimum, worst ratio first, five rows.
    sql`select id, nama, stok, stok_minimum
          from products
         where not arsip and stok <= stok_minimum
         order by (stok::numeric / greatest(stok_minimum, 1)) asc,
                  (stok - stok_minimum) asc, nama asc, id asc
         limit 5`,

    // 4 — the drawer: the same derived balance `/kas` reads (architecture §9.1).
    sql`select coalesce(sum(case arah when 'masuk' then nominal else -nominal end), 0)::bigint as saldo
          from kas_entries`,

    // 5 — last six sales today, member name joined for the METODE cell.
    sql`select s.id, s.no_struk, s.created_at, s.jumlah_item, s.total, s.metode, s.status,
               p.nama as member
          from sales s
          left join pelanggan p on p.id = s.pelanggan_id
         where s.tanggal = ${tanggal}::date
         order by s.created_at desc, s.id desc
         limit 6`,

    // 6 — outstanding kasbon total + the active count the sidebar badge shows.
    sql`select coalesce(sum(sisa), 0)::bigint as sisa, count(*)::int as aktif
          from kasbons
         where status = 'aktif'`,
  ])) as unknown as [
    HariRow[],
    SeriRow[],
    StokRow[],
    KasRow[],
    SaleRow[],
    KasbonRow[],
  ]

  const h = hari[0]
  const k = kasbon[0]

  return {
    tanggal,
    omzet: String(h?.omzet ?? '0'),
    omzetKemarin: String(h?.omzet_kemarin ?? '0'),
    trxSelesai: h?.trx_selesai ?? 0,
    trxVoid: h?.trx_void ?? 0,
    laba: String(h?.laba ?? '0'),
    kasSaldo: String(kas[0]?.saldo ?? '0'),
    kasbonSisa: String(k?.sisa ?? '0'),
    kasbonAktif: k?.aktif ?? 0,
    stokRendah: stok.map((r) => ({
      id: r.id,
      nama: r.nama,
      stok: r.stok,
      stokMinimum: r.stok_minimum,
    })),
    terakhir: trx.map((r) => ({
      id: r.id,
      noStruk: r.no_struk,
      createdAt: iso(r.created_at),
      jumlahItem: r.jumlah_item,
      total: String(r.total),
      metode: r.metode,
      status: r.status,
      member: r.member,
    })),
    omzet7Hari: seri.map((r) => ({ tanggal: r.tanggal, omzet: String(r.omzet) })),
  }
}
