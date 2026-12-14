// lib/reports — read-only aggregates. Every `sales` read filters
// `status = 'selesai'` (a void never counts), every sum is `::bigint` and
// serialized as a string; the page parses once (architecture §2, §9.1).
//
// Kas is the drawer (`SUM(kas_entries)`), not revenue: method split and omzet
// come from `sales` only. Stock valuation is not duplicated here — `nilaiStok()`
// lives in `lib/products` (amendment 2026-12-14).
import { readBatch, sql } from './db'

export type GroupBy = 'hari' | 'minggu' | 'bulan'

export const METODE = ['tunai', 'qris', 'transfer', 'debit', 'kasbon'] as const
export type Metode = (typeof METODE)[number]

export interface LaporanPeriod {
  /** First day of the bucket (`YYYY-MM-DD`), labelled by the page. */
  tanggal: string
  trx: string
  omzet: string
  hpp: string
  laba: string
}

export interface LaporanTotals {
  trx: string
  omzet: string
  hpp: string
  laba: string
  /** `round(omzet / trx)`, `'0'` when there is no transaction. */
  rataRata: string
  /** Kasbons written off whose debt date falls in range. */
  piutangDihapuskan: string
}

export interface LaporanProduk {
  produkId: string
  nama: string
  qty: string
  omzet: string
}

export interface LaporanMetode {
  metode: Metode
  trx: string
  omzet: string
}

export interface LaporanKas {
  masuk: string
  keluar: string
  /** All-time drawer balance up to `to` — the same number `/kas` shows. */
  saldo: string
}

export interface Laporan {
  from: string
  to: string
  groupBy: GroupBy
  period: LaporanPeriod[]
  totals: LaporanTotals
  topQty: LaporanProduk[]
  topOmzet: LaporanProduk[]
  metode: LaporanMetode[]
  kas: LaporanKas
}

const TOP_N = 10

interface PeriodDbRow {
  tanggal: string
  trx: string
  omzet: string
  hpp: string
  laba: string
}

interface ProdukDbRow {
  produk_id: string
  nama: string
  qty: string
  omzet: string
}

interface MetodeDbRow {
  metode: Metode
  trx: string
  omzet: string
}

interface KasDbRow {
  masuk: string
  keluar: string
  saldo: string
}

const uang = (v: unknown): string => String(v ?? '0')

const toProduk = (r: ProdukDbRow): LaporanProduk => ({
  produkId: r.produk_id,
  nama: r.nama,
  qty: uang(r.qty),
  omzet: uang(r.omzet),
})

/** The one ruled percentage split: largest remainder, so the shares total 100. */
export function persenBagian(values: readonly number[]): number[] {
  const total = values.reduce((a, b) => a + b, 0)
  if (total <= 0) return values.map(() => 0)
  const exact = values.map((v) => (v * 100) / total)
  const out = exact.map((v) => Math.floor(v))
  let sisa = 100 - out.reduce((a, b) => a + b, 0)
  const urut = exact
    .map((v, i) => ({ i, frac: v - out[i] }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i)
  for (const { i } of urut) {
    if (sisa <= 0) break
    out[i] += 1
    sisa -= 1
  }
  return out
}

/**
 * One read-only snapshot of six statements: per-period series, top produk by qty
 * and by omzet, method split, drawer summary, written-off receivables.
 * Totals are summed from the series so the KPI strip always equals `tfoot`.
 */
export async function laporan(f: {
  from: string
  to: string
  groupBy: GroupBy
}): Promise<Laporan> {
  const [periodRows, qtyRows, omzetRows, metodeRows, kasRows, piutangRows] = await readBatch([
    sql`with days as (
          select generate_series(${f.from}::date, ${f.to}::date, interval '1 day')::date as tanggal
        ), per_sale as (
          select s.id, s.tanggal, s.total::bigint as total,
                 coalesce(sum(l.harga_modal::bigint * l.qty), 0)::bigint as hpp
            from sales s
            left join sale_lines l on l.sale_id = s.id
           where s.status = 'selesai' and s.tanggal between ${f.from}::date and ${f.to}::date
           group by s.id, s.tanggal, s.total
        ), per_day as (
          select tanggal, count(*)::bigint as trx,
                 sum(total)::bigint as omzet, sum(hpp)::bigint as hpp
            from per_sale
           group by tanggal
        ), j as (
          select d.tanggal,
                 coalesce(per_day.trx, 0)::bigint as trx,
                 coalesce(per_day.omzet, 0)::bigint as omzet,
                 coalesce(per_day.hpp, 0)::bigint as hpp
            from days d
            left join per_day on per_day.tanggal = d.tanggal
        )
        select case ${f.groupBy}::text
                 when 'minggu' then date_trunc('week', j.tanggal)::date
                 when 'bulan'  then date_trunc('month', j.tanggal)::date
                 else j.tanggal
               end::text as tanggal,
               sum(j.trx)::bigint as trx,
               sum(j.omzet)::bigint as omzet,
               sum(j.hpp)::bigint as hpp,
               (sum(j.omzet) - sum(j.hpp))::bigint as laba
          from j
         group by 1
         order by 1`,
    sql`select l.produk_id, max(l.nama_produk) as nama,
               sum(l.qty)::bigint as qty, sum(l.subtotal)::bigint as omzet
          from sale_lines l
          join sales s on s.id = l.sale_id
         where s.status = 'selesai' and s.tanggal between ${f.from}::date and ${f.to}::date
         group by l.produk_id
         order by qty desc, nama, l.produk_id
         limit ${TOP_N}`,
    sql`select l.produk_id, max(l.nama_produk) as nama,
               sum(l.qty)::bigint as qty, sum(l.subtotal)::bigint as omzet
          from sale_lines l
          join sales s on s.id = l.sale_id
         where s.status = 'selesai' and s.tanggal between ${f.from}::date and ${f.to}::date
         group by l.produk_id
         order by omzet desc, nama, l.produk_id
         limit ${TOP_N}`,
    sql`select m.metode,
               coalesce(v.trx, 0)::bigint as trx,
               coalesce(v.omzet, 0)::bigint as omzet
          from (values ('tunai'), ('qris'), ('transfer'), ('debit'), ('kasbon')) as m(metode)
          left join (
            select metode, count(*)::bigint as trx, sum(total)::bigint as omzet
              from sales
             where status = 'selesai' and tanggal between ${f.from}::date and ${f.to}::date
             group by metode
          ) v on v.metode = m.metode
         order by array_position(array['tunai', 'qris', 'transfer', 'debit', 'kasbon'], m.metode)`,
    sql`select coalesce(sum(nominal) filter (
                 where arah = 'masuk' and tanggal between ${f.from}::date and ${f.to}::date), 0)::bigint as masuk,
               coalesce(sum(nominal) filter (
                 where arah = 'keluar' and tanggal between ${f.from}::date and ${f.to}::date), 0)::bigint as keluar,
               coalesce(sum(case when arah = 'masuk' then nominal else -nominal end)
                 filter (where tanggal <= ${f.to}::date), 0)::bigint as saldo
          from kas_entries`,
    // `kasbons` carries no write-off timestamp: the range bounds the debt's
    // creation date, the only date the row has (architecture §8 Q1 keeps the
    // amount out of profit — it is explained on its own KPI line). Write-off
    // leaves `sisa` untouched, so `sisa` is the amount written off.
    sql`select coalesce(sum(sisa), 0)::bigint as total
          from kasbons
         where status = 'dihapuskan'
           and (created_at at time zone 'Asia/Jakarta')::date between ${f.from}::date and ${f.to}::date`,
  ])

  const period = (periodRows as unknown as PeriodDbRow[]).map((r) => ({
    tanggal: String(r.tanggal),
    trx: uang(r.trx),
    omzet: uang(r.omzet),
    hpp: uang(r.hpp),
    laba: uang(r.laba),
  }))

  const sum = (pick: (p: LaporanPeriod) => string): string =>
    period.reduce((acc, p) => acc + BigInt(pick(p)), BigInt(0)).toString()

  const trx = sum((p) => p.trx)
  const omzet = sum((p) => p.omzet)
  const hpp = sum((p) => p.hpp)
  const laba = sum((p) => p.laba)
  const n = BigInt(trx)

  const kas = kasRows[0] as unknown as KasDbRow | undefined

  return {
    from: f.from,
    to: f.to,
    groupBy: f.groupBy,
    period,
    totals: {
      trx,
      omzet,
      hpp,
      laba,
      rataRata: n > BigInt(0) ? ((BigInt(omzet) + n / BigInt(2)) / n).toString() : '0',
      piutangDihapuskan: uang((piutangRows[0] as { total?: string } | undefined)?.total),
    },
    topQty: (qtyRows as unknown as ProdukDbRow[]).map(toProduk),
    topOmzet: (omzetRows as unknown as ProdukDbRow[]).map(toProduk),
    metode: (metodeRows as unknown as MetodeDbRow[]).map((r) => ({
      metode: r.metode,
      trx: uang(r.trx),
      omzet: uang(r.omzet),
    })),
    kas: {
      masuk: uang(kas?.masuk),
      keluar: uang(kas?.keluar),
      saldo: uang(kas?.saldo),
    },
  }
}
