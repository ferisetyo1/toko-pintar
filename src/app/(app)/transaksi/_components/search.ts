// URL is the only filter state (ticket 06). Presets resolve to `tanggal`
// bounds server-side from `businessDate()`, so a reload reproduces the list.
import { addDays, businessDate, formatTanggal, monthRange } from '@/lib/date'
import { METODE, type Metode } from '@/lib/receipt'
import { oneOf, tanggal, text, type Parsed } from '@/lib/validate'

export const PAGE_SIZE = 50

export const RANGE_KEYS = ['hari', '7d', 'bulan', 'kustom'] as const
export type RangeKey = (typeof RANGE_KEYS)[number]

export const RANGE_CHIPS: { key: RangeKey; label: string }[] = [
  { key: 'hari', label: 'Hari ini' },
  { key: '7d', label: '7 hari' },
  { key: 'bulan', label: 'Bulan ini' },
  { key: 'kustom', label: 'Kustom' },
]

export const DEFAULT_RANGE: RangeKey = 'bulan'

const STATUS = ['selesai', 'void'] as const
export type SaleStatusFilter = (typeof STATUS)[number]

export interface SalesSearch {
  range: RangeKey
  from: string
  to: string
  metode?: Metode
  q: string
  member?: string
  status?: SaleStatusFilter
  page: number
  /** Indonesian message when `Kustom` was rejected; presets stay valid. */
  error?: string
}

const one = (v: string | string[] | undefined): string =>
  Array.isArray(v) ? (v[0] ?? '') : (v ?? '')

export function labelRentang(from: string, to: string): string {
  return from === to ? formatTanggal(from) : `${formatTanggal(from)} – ${formatTanggal(to)}`
}

export function readSalesSearch(sp: Record<string, string | string[] | undefined>): SalesSearch {
  const today = businessDate()
  const requested = one(sp.range)
  const range: RangeKey = (RANGE_KEYS as readonly string[]).includes(requested)
    ? (requested as RangeKey)
    : DEFAULT_RANGE

  const metodeParsed = oneOf(one(sp.metode), METODE, 'metode')
  const statusParsed = oneOf(one(sp.status), STATUS, 'status')
  const qParsed = text(one(sp.q), { field: 'q', max: 40, min: 0 })
  const memberParsed = text(one(sp.member), { field: 'member', max: 40, min: 0 })
  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1)

  const base = {
    metode: metodeParsed.ok ? metodeParsed.value : undefined,
    q: qParsed.ok ? qParsed.value.trim() : '',
    member: memberParsed.ok && memberParsed.value ? memberParsed.value : undefined,
    status: statusParsed.ok ? statusParsed.value : undefined,
    page,
  }

  if (range === 'kustom') {
    const from: Parsed<string> = tanggal(one(sp.from), 'from')
    const to: Parsed<string> = tanggal(one(sp.to), 'to')
    if (!from.ok || !to.ok) {
      return {
        ...base,
        range,
        from: addDays(today, -6),
        to: today,
        error: 'Tanggal awal dan akhir harus diisi (format YYYY-MM-DD).',
      }
    }
    if (from.value > to.value) {
      return {
        ...base,
        range,
        from: from.value,
        to: to.value,
        error: 'Tanggal awal harus sebelum tanggal akhir.',
      }
    }
    return { ...base, range, from: from.value, to: to.value }
  }

  const bounds =
    range === 'hari'
      ? { from: today, to: today }
      : range === 'bulan'
        ? monthRange(today)
        : { from: addDays(today, -6), to: today }
  return { ...base, range, ...bounds }
}

/** One href builder, so chips, filters, the member chip and pages keep each other. */
export function salesHref(f: Partial<SalesSearch>): string {
  const p = new URLSearchParams()
  if (f.range && f.range !== DEFAULT_RANGE) p.set('range', f.range)
  if (f.range === 'kustom' && f.from && f.to) {
    p.set('from', f.from)
    p.set('to', f.to)
  }
  if (f.metode) p.set('metode', f.metode)
  if (f.q) p.set('q', f.q)
  if (f.member) p.set('member', f.member)
  if (f.status) p.set('status', f.status)
  if (f.page && f.page > 1) p.set('page', String(f.page))
  const qs = p.toString()
  return qs ? `/transaksi?${qs}` : '/transaksi'
}
