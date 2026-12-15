import { requireAccess } from '@/lib/auth'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { Money } from '@/components/ui/money'
import { PageHeader } from '@/components/ui/page-header'
import { Select } from '@/components/ui/select'
import { cn } from '@/components/ui/cn'
import { TZ } from '@/lib/date'
import { getMember } from '@/lib/pelanggan'
import { METODE_LABEL } from '@/lib/receipt'
import { listSales } from '@/lib/sales-read'
import {
  PAGE_SIZE,
  RANGE_CHIPS,
  labelRentang,
  readSalesSearch,
  salesHref,
} from './_components/search'

export const metadata: Metadata = { title: 'Transaksi' }

const METODE_OPTIONS = [
  { value: '', label: 'Semua metode' },
  { value: 'tunai', label: 'Tunai' },
  { value: 'qris', label: 'QRIS' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'debit', label: 'Debit' },
  { value: 'kasbon', label: 'Kasbon' },
]

const JAM = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

function jam(iso: string): string {
  const at = new Date(iso)
  return Number.isNaN(at.getTime()) ? '—' : JAM.format(at)
}

export default async function TransaksiPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await requireAccess('transaksi')
  const sp = await searchParams
  const search = readSalesSearch(sp)
  const offset = (search.page - 1) * PAGE_SIZE

  const [list, member] = await Promise.all([
    listSales({
      from: search.from,
      to: search.to,
      metode: search.metode,
      q: search.q,
      member: search.member,
      status: search.status,
      limit: PAGE_SIZE,
      offset,
    }),
    search.member ? getMember(search.member) : Promise.resolve(null),
  ])

  const from = list.total === 0 ? 0 : offset + 1
  const to = Math.min(offset + PAGE_SIZE, list.total)
  const filters = { ...search, from: search.from, to: search.to }

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Transaksi" subtitle={`${list.total} transaksi · ${labelRentang(search.from, search.to)}`} />

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Rentang transaksi" className="flex flex-wrap items-center gap-1.5">
          {RANGE_CHIPS.map((chip) => {
            const active = chip.key === search.range
            return (
              <Link
                key={chip.key}
                href={salesHref({ ...filters, range: chip.key, page: 1 })}
                aria-current={active ? "true" : undefined}
                className={cn(
                  'inline-flex h-8 items-center rounded-full border px-3.5 text-sm whitespace-nowrap transition-colors duration-[120ms] ease-out',
                  active
                    ? 'border-primary bg-primary font-medium text-ink-inverse hover:bg-primary-hover'
                    : 'border-border bg-surface text-ink hover:border-border-strong hover:bg-surface-2',
                )}
              >
                {chip.label}
              </Link>
            )
          })}
        </div>

        {search.member ? (
          <span className="inline-flex h-7 items-center gap-1 rounded-sm border border-primary-soft bg-primary-soft px-2 text-xs text-primary-ink">
            Member · {member?.nama ?? 'terpilih'}
            <Link
              href={salesHref({ ...filters, member: undefined, page: 1 })}
              aria-label="Hapus filter member"
              className="inline-flex size-4 items-center justify-center rounded-sm hover:bg-surface-3"
            >
              <Icon name="x" size={14} />
            </Link>
          </span>
        ) : null}

        <form action="/transaksi" method="get" role="search" className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="range" value={search.range} />
          {search.member ? <input type="hidden" name="member" value={search.member} /> : null}
          {search.range === 'kustom' ? (
            <>
              <label htmlFor="transaksi-dari" className="sr-only">
                Dari tanggal
              </label>
              <Input
                id="transaksi-dari"
                name="from"
                type="date"
                size={32}
                defaultValue={search.from}
                required
                className="w-[132px]"
                invalid={Boolean(search.error)}
              />
              <label htmlFor="transaksi-sampai" className="sr-only">
                Sampai tanggal
              </label>
              <Input
                id="transaksi-sampai"
                name="to"
                type="date"
                size={32}
                defaultValue={search.to}
                required
                className="w-[132px]"
                invalid={Boolean(search.error)}
              />
            </>
          ) : null}
          <label htmlFor="transaksi-metode" className="sr-only">
            Metode pembayaran
          </label>
          <Select
            id="transaksi-metode"
            name="metode"
            size={40}
            defaultValue={search.metode ?? ''}
            options={METODE_OPTIONS}
            className="w-[120px]"
          />
          <Input
            name="q"
            type="search"
            size={40}
            defaultValue={search.q}
            placeholder="Cari no_struk"
            aria-label="Cari no_struk"
            className="w-60"
          />
          <Button type="submit" size="lg" variant="secondary">
            Cari
          </Button>
        </form>
      </div>

      {search.error ? (
        <p role="alert" className="text-xs text-danger-ink">
          {search.error}
        </p>
      ) : null}

      <Card padded={0} className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Daftar transaksi pada rentang ini</caption>
            <thead className="bg-surface-2">
              <tr className="h-[30px]">
                {[
                  ['NO STRUK', 'text-left'],
                  ['WAKTU', 'text-left'],
                  ['PELANGGAN', 'text-left'],
                  ['ITEM', 'text-right'],
                  ['TOTAL', 'text-right'],
                  ['METODE', 'text-left'],
                  ['STATUS', 'text-left'],
                ].map(([label, align]) => (
                  <th
                    key={label}
                    scope="col"
                    className={cn(
                      'px-2 text-2xs font-medium tracking-[0.04em] whitespace-nowrap text-ink-muted uppercase',
                      align,
                    )}
                  >
                    {label}
                  </th>
                ))}
                <th scope="col" className="w-10 px-2">
                  <span className="sr-only">Aksi</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.rows.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      compact
                      icon="receipt"
                      title="Tidak ada transaksi pada rentang ini"
                      hint={
                        search.q || search.metode || search.member
                          ? 'Coba hapus pencarian atau filter.'
                          : 'Ubah rentang tanggal untuk melihat transaksi lain.'
                      }
                    />
                  </td>
                </tr>
              ) : (
                list.rows.map((row) => (
                  <tr
                    key={row.id}
                    className="group relative h-[34px] border-b border-border-subtle last:border-b-0 hover:bg-surface-2"
                  >
                    <td className="px-2">
                      <Link
                        href={`/transaksi/${row.id}`}
                        className="font-mono text-xs font-medium text-ink after:absolute after:inset-0 after:content-[''] hover:text-primary-ink"
                      >
                        {row.noStruk}
                      </Link>
                    </td>
                    <td className="px-2 whitespace-nowrap text-ink-muted tabular-nums">
                      {jam(row.createdAt)}
                    </td>
                    <td className="px-2 truncate text-ink">{row.pelangganNama ?? '—'}</td>
                    <td className="px-2 text-right text-ink-muted tabular-nums">{row.jumlahItem}</td>
                    <td className="px-2 text-right">
                      <Money value={row.total} tone={row.status === 'void' ? 'strike' : 'default'} />
                    </td>
                    <td className="px-2 whitespace-nowrap text-ink-muted">
                      {METODE_LABEL[row.metode]}
                    </td>
                    <td className="px-2">
                      <Badge tone={row.status === 'void' ? 'danger' : 'neutral'}>
                        {row.status === 'void' ? 'Void' : 'Selesai'}
                      </Badge>
                    </td>
                    <td className="relative z-10 px-1 text-right">
                      <Link
                        href={`/struk/${row.id}`}
                        aria-label={`Cetak ${row.noStruk}`}
                        title="Cetak"
                        className="inline-flex size-7 items-center justify-center rounded-sm text-ink-muted opacity-0 transition-opacity hover:bg-surface-3 hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 max-[1279px]:opacity-100"
                      >
                        <Icon name="printer" size={14} />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex min-h-10 items-center justify-between gap-3 border-t border-border-subtle px-3 py-2">
          <p aria-live="polite" className="text-xs text-ink-muted">
            {from}–{to} dari {list.total} transaksi
          </p>
          <Pager page={search.page} total={list.total} search={filters} />
        </div>
      </Card>
    </div>
  )
}

/** Server-rendered pager: a page change is a navigation, not client state. */
function Pager({
  page,
  total,
  search,
}: {
  page: number
  total: number
  search: Parameters<typeof salesHref>[0]
}) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  return (
    <nav aria-label="Navigasi halaman" className="flex items-center gap-1">
      {page > 1 ? (
        <Link
          href={salesHref({ ...search, page: page - 1 })}
          aria-label="Halaman sebelumnya"
          className="inline-flex size-7 items-center justify-center rounded-sm border border-border bg-surface text-ink hover:bg-surface-2"
        >
          <Icon name="chevron-left" size={14} />
        </Link>
      ) : (
        <span className="inline-flex size-7 items-center justify-center rounded-sm border border-border text-ink-subtle opacity-45">
          <Icon name="chevron-left" size={14} />
        </span>
      )}
      <span className="min-w-12 text-center text-xs text-ink-muted tabular-nums">
        {page}/{pages}
      </span>
      {page < pages ? (
        <Link
          href={salesHref({ ...search, page: page + 1 })}
          aria-label="Halaman berikutnya"
          className="inline-flex size-7 items-center justify-center rounded-sm border border-border bg-surface text-ink hover:bg-surface-2"
        >
          <Icon name="chevron-right" size={14} />
        </Link>
      ) : (
        <span className="inline-flex size-7 items-center justify-center rounded-sm border border-border text-ink-subtle opacity-45">
          <Icon name="chevron-right" size={14} />
        </span>
      )}
    </nav>
  )
}
