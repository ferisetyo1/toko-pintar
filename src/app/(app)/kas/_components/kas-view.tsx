'use client'

// `/kas` screen: toolbar filters in the URL, dense running-balance ledger, and
// the sticky drawer aside (saldo + tutup buku + last 7 closes).
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { cn } from '@/components/ui/cn'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { Money } from '@/components/ui/money'
import { PageHeader } from '@/components/ui/page-header'
import { Pagination } from '@/components/ui/pagination'
import { SearchInput } from '@/components/ui/search-input'
import { Select } from '@/components/ui/select'
import { ToastProvider } from '@/components/ui/toast'
import { Toolbar } from '@/components/ui/toolbar'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import type { KasArah, KasClosure, KasRow } from '@/lib/kas'
import { TZ, addDays, formatDateTime, formatTanggal, monthRange } from '@/lib/date'
import { KasClose, KasClosuresTable } from './kas-close'
import { KasEntryModal, labelKategori } from './kas-entry-modal'

export type KasViewParams = {
  from: string
  to: string
  arah?: KasArah
  kategori?: string
  q?: string
  page: number
}

export type KasViewProps = {
  rows: KasRow[]
  total: number
  masuk: string
  keluar: string
  saldo: string
  saldoAkhir: string
  closure: KasClosure | null
  closures: KasClosure[]
  kategoriTersedia: string[]
  kategoriMasuk: readonly string[]
  kategoriKeluar: readonly string[]
  today: string
  params: KasViewParams
}

const PAGE_SIZE = 50

export function KasView(props: KasViewProps) {
  return (
    <ToastProvider>
      <KasBook {...props} />
    </ToastProvider>
  )
}

function KasBook({
  rows,
  total,
  masuk,
  keluar,
  saldo,
  saldoAkhir,
  closure,
  closures,
  kategoriTersedia,
  kategoriMasuk,
  kategoriKeluar,
  today,
  params,
}: KasViewProps) {
  const router = useRouter()
  const [entryOpen, setEntryOpen] = useState(false)

  function href(next: Partial<KasViewParams>, resetPage = true): string {
    const merged: KasViewParams = { ...params, ...(resetPage ? { page: 1 } : {}), ...next }
    const sp = new URLSearchParams()
    sp.set('from', merged.from)
    sp.set('to', merged.to)
    if (merged.arah) sp.set('arah', merged.arah)
    if (merged.kategori) sp.set('kategori', merged.kategori)
    if (merged.q?.trim()) sp.set('q', merged.q.trim())
    if (merged.page > 1) sp.set('page', String(merged.page))
    return `/kas?${sp.toString()}`
  }

  const presets = [
    { label: 'Hari ini', from: today, to: today },
    { label: '7 hari', from: addDays(today, -6), to: today },
    { label: 'Bulan ini', ...monthRange(today) },
  ]

  const kategoriOptions = Array.from(
    new Set([...kategoriMasuk, ...kategoriKeluar, ...kategoriTersedia]),
  ).map((k) => ({ value: k, label: labelKategori(k) }))

  const columns: DataTableColumn<KasRow>[] = [
    {
      key: 'waktu',
      header: 'WAKTU',
      width: '72px',
      render: (row) => (
        <span className="text-xs text-ink-muted tabular-nums" title={formatDateTime(row.createdAt)}>
          {jam(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'kategori',
      header: 'KATEGORI',
      width: '120px',
      render: (row) => <span className="text-xs text-ink-muted">{labelKategori(row.kategori)}</span>,
    },
    {
      key: 'keterangan',
      header: 'KETERANGAN',
      render: (row) => (
        <span className="block max-w-[360px] truncate text-sm text-ink" title={row.keterangan}>
          {row.keterangan || '—'}
        </span>
      ),
    },
    {
      key: 'masuk',
      header: 'MASUK',
      align: 'right',
      width: '110px',
      render: (row) =>
        row.arah === 'masuk' ? (
          <Money value={row.nominal} tone="positive" />
        ) : (
          <span className="text-ink-subtle">—</span>
        ),
    },
    {
      key: 'keluar',
      header: 'KELUAR',
      align: 'right',
      width: '110px',
      render: (row) =>
        row.arah === 'keluar' ? (
          <Money value={row.nominal} tone="negative" />
        ) : (
          <span className="text-ink-subtle">—</span>
        ),
    },
    {
      key: 'saldo',
      header: 'SALDO',
      align: 'right',
      width: '120px',
      render: (row) => <Money value={row.saldo} className="font-semibold" />,
    },
  ]

  const subtitle =
    params.from === params.to
      ? formatTanggal(params.to, 'panjang')
      : `${formatTanggal(params.from)} – ${formatTanggal(params.to, 'panjang')}`

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Kas" subtitle={subtitle} />

      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-3">
          <Toolbar>
            <div role="group" aria-label="Rentang tanggal" className="flex items-center gap-1">
              {presets.map((preset) => {
                const active = params.from === preset.from && params.to === preset.to
                return (
                  <button
                    key={preset.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => router.push(href({ from: preset.from, to: preset.to }))}
                    className={cn(
                      'inline-flex h-7 items-center rounded-sm border px-2.5 text-sm whitespace-nowrap transition-colors duration-[120ms] ease-out',
                      active
                        ? 'border-primary-soft bg-primary-soft font-medium text-primary-ink'
                        : 'border-border bg-surface text-ink hover:border-border-strong hover:bg-surface-2',
                    )}
                  >
                    {preset.label}
                  </button>
                )
              })}
            </div>

            <div className="w-[120px]">
              <Select
                aria-label="Arah"
                value={params.arah ?? ''}
                placeholder="Semua arah"
                options={[
                  { value: 'masuk', label: 'Masuk' },
                  { value: 'keluar', label: 'Keluar' },
                ]}
                onChange={(e) => router.push(href({ arah: (e.target.value || undefined) as KasArah | undefined }))}
              />
            </div>

            <div className="w-[150px]">
              <Select
                aria-label="Kategori"
                value={params.kategori ?? ''}
                placeholder="Semua kategori"
                options={kategoriOptions}
                onChange={(e) => router.push(href({ kategori: e.target.value || undefined }))}
              />
            </div>

            <KasSearch
              key={params.q ?? ''}
              initial={params.q}
              onNavigate={(next) => router.push(href({ q: next }))}
            />

            <Button
              variant="primary"
              size="md"
              className="ml-auto"
              iconLeft={<Icon name="plus" size={14} />}
              onClick={() => setEntryOpen(true)}
            >
              Catat kas
            </Button>
          </Toolbar>

          <Card padded={0}>
            <DataTable
              columns={columns}
              rows={rows}
              rowKey={(row) => row.id}
              caption="Mutasi kas, terbaru di atas, dengan saldo berjalan"
              empty={
                <EmptyState
                  icon="wallet"
                  title="Belum ada mutasi kas"
                  hint="Catat kas masuk atau keluar untuk mulai."
                />
              }
            />

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-2 px-3 py-2">
              <span className="text-xs text-ink-muted">
                Total {formatTanggal(params.from)} – {formatTanggal(params.to)}
              </span>
              <div className="flex flex-wrap items-center gap-4">
                <span className="flex items-center gap-1.5 text-xs text-ink-muted">
                  Masuk <Money value={masuk} tone="positive" size={12} />
                </span>
                <span className="flex items-center gap-1.5 text-xs text-ink-muted">
                  Keluar <Money value={keluar} tone="negative" size={12} />
                </span>
                <span className="flex items-center gap-1.5 text-xs text-ink-muted">
                  Saldo akhir <Money value={saldoAkhir} size={12} className="font-semibold" />
                </span>
              </div>
            </div>
          </Card>

          <Pagination
            page={params.page}
            pageSize={PAGE_SIZE}
            total={total}
            onPage={(page) => router.push(href({ page }, false))}
          />
        </div>

        <aside aria-label="Saldo dan tutup buku" className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-0">
          <Card padded={12}>
            <p className="text-xs text-ink-muted">Saldo kas (laci)</p>
            <div aria-live="polite" className="mt-1">
              <Money value={saldo} size={28} />
            </div>
            <p className="mt-1 text-2xs text-ink-muted">dihitung · semua kas fisik</p>
          </Card>

          <KasClose today={today} saldo={saldo} closure={closure} />

          <KasClosuresTable closures={closures} />
        </aside>
      </div>

      <KasEntryModal
        open={entryOpen}
        onClose={() => setEntryOpen(false)}
        kategoriMasuk={kategoriMasuk}
        kategoriKeluar={kategoriKeluar}
      />
    </div>
  )
}

function jam(iso: string): string {
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(at)
}

/**
 * Search is local until Enter (a navigation per keystroke would be a query per
 * keystroke). Remounted with `key={params.q}` so back/forward resets it without
 * a state-syncing effect.
 */
function KasSearch({
  initial,
  onNavigate,
}: {
  initial?: string
  onNavigate: (q: string | undefined) => void
}) {
  const [q, setQ] = useState(initial ?? '')
  return (
    <form
      role="search"
      className="w-[200px]"
      onSubmit={(e) => {
        e.preventDefault()
        onNavigate(q.trim() || undefined)
      }}
    >
      <SearchInput
        value={q}
        onChange={(next) => {
          setQ(next)
          if (next === '') onNavigate(undefined)
        }}
        placeholder="Cari keterangan…"
        aria-label="Cari mutasi kas"
      />
    </form>
  )
}
