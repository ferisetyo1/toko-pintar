// lib/date — the single place the business timezone is applied (Asia/Jakarta).
// `tanggal` columns are written from `businessDate()`; reports group by them,
// never by casting a timestamptz.
export const TZ = 'Asia/Jakarta'

const BULAN_RINGKAS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
]
const BULAN_PANJANG = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

/** `'2026-12-14'` for the current (or given) instant in Asia/Jakarta. */
export function businessDate(at: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at)
}

/** `'2026-12-14'` → `'20261214'` (the `no_struk` middle segment). */
export function dateCompact(tanggal: string): string {
  return tanggal.replace(/-/g, '')
}

function parts(tanggal: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tanggal)
  if (!m) return null
  return [Number(m[1]), Number(m[2]), Number(m[3])]
}

function iso(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export function addDays(tanggal: string, n: number): string {
  const p = parts(tanggal)
  if (!p) return tanggal
  const at = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n))
  return iso(at.getUTCFullYear(), at.getUTCMonth() + 1, at.getUTCDate())
}

export function monthRange(tanggal: string): { from: string; to: string } {
  const p = parts(tanggal)
  if (!p) return { from: tanggal, to: tanggal }
  const [y, m] = p
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { from: iso(y, m, 1), to: iso(y, m, last) }
}

/** `'2026-12-14'` → `'14 Des 2026'` (default) or `'14 Desember 2026'`. */
export function formatTanggal(tanggal: string, style: 'ringkas' | 'panjang' = 'ringkas'): string {
  const p = parts(tanggal)
  if (!p) return tanggal
  const [y, m, d] = p
  if (m < 1 || m > 12) return tanggal
  const bulan = style === 'panjang' ? BULAN_PANJANG[m - 1] : BULAN_RINGKAS[m - 1]
  return `${d} ${bulan} ${y}`
}

/** `created_at` → `'14 Des 2026 14:30'` in Asia/Jakarta. */
export function formatDateTime(at: Date | string): string {
  const date = at instanceof Date ? at : new Date(at)
  if (Number.isNaN(date.getTime())) return '-'
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  const get = (type: Intl.DateTimeFormatPartTypes) => f.formatToParts(date).find((p) => p.type === type)?.value ?? ''
  const y = Number(get('year'))
  const m = Number(get('month'))
  const d = Number(get('day'))
  const jam = get('hour') === '24' ? '00' : get('hour')
  if (!y || !m || !d) return '-'
  const bulan = BULAN_RINGKAS[m - 1] ?? ''
  return `${d} ${bulan} ${y} ${jam}:${get('minute')}`
}
