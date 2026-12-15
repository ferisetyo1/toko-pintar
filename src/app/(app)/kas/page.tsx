import { requireAccess } from '@/lib/auth'
import type { Metadata } from 'next'
import { KATEGORI_KELUAR, KATEGORI_MASUK, kasOverview, type KasArah, type KasFilter } from '@/lib/kas'
import { businessDate } from '@/lib/date'
import { int, oneOf, tanggal, text } from '@/lib/validate'
import { KasView } from './_components/kas-view'

export const metadata: Metadata = { title: 'Kas' }

const PAGE_SIZE = 50

type SearchParams = Record<string, string | string[] | undefined>

const first = (v: string | string[] | undefined): string | undefined =>
  Array.isArray(v) ? v[0] : v

/**
 * `/kas` — the drawer book. Filters live in the URL, the range is resolved
 * server-side from `businessDate()` so a bare `/kas` is always today, and the
 * whole screen is one read snapshot (`readBatch` inside `kasOverview`).
 */
export default async function KasPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAccess('kas')
  const sp = await searchParams
  const today = businessDate()

  const fromParsed = tanggal(first(sp.from), 'from')
  const toParsed = tanggal(first(sp.to), 'to')
  let from = fromParsed.ok ? fromParsed.value : today
  let to = toParsed.ok ? toParsed.value : today
  if (from > to) [from, to] = [to, from]

  const arahParsed = oneOf(first(sp.arah), ['masuk', 'keluar'] as const, 'arah')
  const arah: KasArah | undefined = arahParsed.ok ? arahParsed.value : undefined

  const kategoriParsed = text(first(sp.kategori) ?? '', { field: 'kategori', max: 40, min: 0 })
  const kategori = kategoriParsed.ok && kategoriParsed.value ? kategoriParsed.value : undefined

  const qParsed = text(first(sp.q) ?? '', { field: 'q', max: 80, min: 0 })
  const q = qParsed.ok && qParsed.value ? qParsed.value : undefined

  const pageParsed = int(first(sp.page), { field: 'page', min: 1, max: 100_000 })
  const page = pageParsed.ok ? pageParsed.value : 1

  const filter: KasFilter = {
    from,
    to,
    arah,
    kategori,
    q,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  }

  const data = await kasOverview(filter, today)

  return (
    <KasView
      rows={data.rows}
      total={data.total}
      masuk={data.masuk}
      keluar={data.keluar}
      saldo={data.saldo}
      saldoAkhir={data.saldoAkhir}
      closure={data.closure}
      closures={data.closures}
      kategoriTersedia={data.kategoriTersedia}
      kategoriMasuk={KATEGORI_MASUK}
      kategoriKeluar={KATEGORI_KELUAR}
      today={today}
      params={{ from, to, arah, kategori, q, page }}
    />
  )
}
