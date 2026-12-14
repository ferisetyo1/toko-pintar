// Range resolution for /laporan — pure, no DB. Presets are `tanggal` bounds
// computed from `businessDate()`, so a bare `/laporan` always answers the same
// question (architecture §2, design §6.15).
import { addDays, businessDate, formatTanggal, monthRange } from '@/lib/date'
import type { GroupBy } from '@/lib/reports'

export const RANGE_KEYS = ['hari', '7d', '30d', 'bulan', 'kustom'] as const
export type RangeKey = (typeof RANGE_KEYS)[number]

export const RANGE_CHIPS: { key: RangeKey; label: string }[] = [
  { key: 'hari', label: 'Hari ini' },
  { key: '7d', label: '7 hari' },
  { key: '30d', label: '30 hari' },
  { key: 'bulan', label: 'Bulan ini' },
  { key: 'kustom', label: 'Kustom' },
]

export type SortProduk = 'qty' | 'omzet'

export interface ResolvedRange {
  key: RangeKey
  from: string
  to: string
  /** `8–14 Des 2026` */
  label: string
  groupBy: GroupBy
  /** Indonesian message when `Kustom` was rejected; the presets stay valid. */
  error?: string
}

const MAKS_HARI = 366

const one = (v: string | string[] | undefined): string => (typeof v === 'string' ? v.trim() : '')

/** Real `YYYY-MM-DD` calendar date, or null. */
function tanggalValid(v: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const at = new Date(Date.UTC(y, mo - 1, d))
  return at.getUTCFullYear() === y && at.getUTCMonth() === mo - 1 && at.getUTCDate() === d ? v : null
}

/** Inclusive day count between two `YYYY-MM-DD` strings. */
function jumlahHari(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)
  return Math.round(ms / 86_400_000) + 1
}

/** Grouping follows the span: up to 31 days per day, 120 per week, else month. */
function kelompok(from: string, to: string): GroupBy {
  const n = jumlahHari(from, to)
  if (n <= 31) return 'hari'
  return n <= 120 ? 'minggu' : 'bulan'
}

export function labelRentang(from: string, to: string): string {
  if (from === to) return formatTanggal(from)
  const a = formatTanggal(from).split(' ')
  const b = formatTanggal(to).split(' ')
  if (a.length === 3 && b.length === 3 && a[1] === b[1] && a[2] === b[2]) {
    return `${Number(a[0])}–${Number(b[0])} ${a[1]} ${a[2]}`
  }
  return `${formatTanggal(from)} – ${formatTanggal(to)}`
}

export function labelPeriode(tanggal: string, groupBy: GroupBy): string {
  if (groupBy === 'minggu') return `Pekan ${formatTanggal(tanggal)}`
  if (groupBy === 'bulan') return formatTanggal(tanggal, 'panjang').replace(/^\d+\s+/, '')
  return formatTanggal(tanggal)
}

/** One href builder, so every chip, sort toggle and retry keeps the other params. */
export function laporanHref(p: {
  range: RangeKey
  from?: string
  to?: string
  sort?: SortProduk
}): string {
  const q = new URLSearchParams({ range: p.range, sort: p.sort ?? 'qty' })
  if (p.range === 'kustom' && p.from && p.to) {
    q.set('from', p.from)
    q.set('to', p.to)
  }
  return `/laporan?${q.toString()}`
}

export function resolveRange(params: Record<string, string | string[] | undefined>): ResolvedRange {
  const today = businessDate()
  const key = (RANGE_KEYS as readonly string[]).includes(one(params.range))
    ? (one(params.range) as RangeKey)
    : '7d'

  /** A rejected `Kustom` falls back to the 7-day preset so the page still answers. */
  function gagal(error: string): ResolvedRange {
    const from = addDays(today, -6)
    return {
      key: 'kustom',
      from,
      to: today,
      label: labelRentang(from, today),
      groupBy: 'hari',
      error,
    }
  }

  if (key === 'kustom') {
    const from = tanggalValid(one(params.from))
    const to = tanggalValid(one(params.to))
    if (!from || !to) {
      return gagal('Tanggal awal dan akhir harus diisi (format YYYY-MM-DD).')
    }
    if (from > to) return gagal('Tanggal awal harus sebelum tanggal akhir.')
    if (jumlahHari(from, to) > MAKS_HARI) {
      return gagal(`Rentang maksimal ${MAKS_HARI} hari.`)
    }
    return { key, from, to, label: labelRentang(from, to), groupBy: kelompok(from, to) }
  }

  const { from, to } =
    key === 'hari'
      ? { from: today, to: today }
      : key === 'bulan'
        ? monthRange(today)
        : { from: addDays(today, key === '7d' ? -6 : -29), to: today }
  return { key, from, to, label: labelRentang(from, to), groupBy: kelompok(from, to) }
}
