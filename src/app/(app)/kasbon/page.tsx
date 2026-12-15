import { requireAccess } from '@/lib/auth'
import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeader } from '@/components/ui/page-header'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { Money } from '@/components/ui/money'
import { StatCard } from '@/components/ui/stat-card'
import { Badge, type BadgeTone } from '@/components/ui/badge'
import { businessDate, formatTanggal } from '@/lib/date'
import { formatRupiah } from '@/lib/money'
import {
  listKasbon,
  outstandingByPelanggan,
  type KasbonFilterStatus,
  type KasbonStatus,
} from '@/lib/kasbon'
import { listMembers, listPelanggan } from '@/lib/pelanggan'
import { cn } from '@/components/ui/cn'
import { CreateKasbonModal } from './_components/create-kasbon-modal'
import { KasbonTabs } from './_components/kasbon-tabs'
import { PaymentModal } from './_components/payment-modal'
import { WriteOffDialog } from './_components/writeoff-dialog'

export const metadata: Metadata = { title: 'Kasbon' }

const PAGE_SIZE = 50
const STATUS_OPTIONS = ['aktif', 'lunas', 'dihapuskan', 'semua'] as const

const STATUS_TONE: Record<KasbonStatus, { tone: BadgeTone; label: string }> = {
  aktif: { tone: 'primary', label: 'Aktif' },
  lunas: { tone: 'success', label: 'Lunas' },
  dihapuskan: { tone: 'danger', label: 'Dihapuskan' },
  batal: { tone: 'neutral', label: 'Batal' },
}

function one(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? '') : (v ?? '')
}

function href(params: Record<string, string | undefined>): string {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v) p.set(k, v)
  const s = p.toString()
  return s ? `/kasbon?${s}` : '/kasbon'
}

export default async function KasbonPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await requireAccess('kasbon')
  const sp = await searchParams
  const tab = one(sp.tab) === 'pelanggan' ? 'pelanggan' : 'kasbon'
  const requested = one(sp.status)
  const status: KasbonFilterStatus = (STATUS_OPTIONS as readonly string[]).includes(requested)
    ? (requested as KasbonFilterStatus)
    : 'aktif'
  const q = one(sp.q).trim()
  const pelangganId = one(sp.pelanggan).trim()
  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1)
  const offset = (page - 1) * PAGE_SIZE
  const tanggal = formatTanggal(businessDate())

  const [outstanding, memberOptions, list, members] = await Promise.all([
    outstandingByPelanggan(),
    listPelanggan(),
    tab === 'kasbon'
      ? listKasbon({ status, q, pelangganId: pelangganId || undefined, limit: PAGE_SIZE, offset })
      : Promise.resolve(null),
    tab === 'pelanggan'
      ? listMembers({ q, limit: PAGE_SIZE, offset })
      : Promise.resolve(null),
  ])

  const totalOutstanding = outstanding.reduce((acc, r) => acc + Number(r.totalSisa), 0)
  const aktifCount = outstanding.reduce((acc, r) => acc + r.kasbonCount, 0)
  const dueSoon = outstanding.reduce((acc, r) => acc + r.jatuhTempoMingguIni, 0)
  const pelangganBerutang = outstanding.length

  const filters = {
    tab: tab === 'pelanggan' ? 'pelanggan' : undefined,
    status: status === 'aktif' ? undefined : status,
    q: q || undefined,
    pelanggan: pelangganId || undefined,
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Kasbon"
        subtitle={
          pelangganBerutang === 0
            ? 'Tidak ada kasbon aktif'
            : `${formatRupiah(totalOutstanding)} dari ${pelangganBerutang} pelanggan`
        }
        actions={
          <CreateKasbonModal
            members={memberOptions.map((m) => ({ id: m.id, nama: m.nama, telepon: m.telepon }))}
          />
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div aria-live="polite" aria-atomic="true">
          <StatCard label="Total outstanding" value={<Money value={totalOutstanding} size={28} />} />
        </div>
        <StatCard label="Kasbon aktif" value={aktifCount} hint="belum lunas" />
        <StatCard label="Jatuh tempo" value={dueSoon} hint="7 hari ke depan" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <KasbonTabs value={tab} status={status} q={q} pelanggan={pelangganId} />
        <form action="/kasbon" method="get" className="flex items-center gap-2" role="search">
          {filters.tab ? <input type="hidden" name="tab" value="pelanggan" /> : null}
          {filters.status ? <input type="hidden" name="status" value={status} /> : null}
          {filters.pelanggan ? <input type="hidden" name="pelanggan" value={pelangganId} /> : null}
          <Input
            name="q"
            type="search"
            size={32}
            defaultValue={q}
            placeholder={tab === 'pelanggan' ? 'Cari pelanggan…' : 'Cari pelanggan / telepon…'}
            aria-label="Cari pelanggan"
            className="w-56"
          />
          <button
            type="submit"
            className="inline-flex h-8 shrink-0 items-center rounded-sm border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2"
          >
            Cari
          </button>
        </form>
      </div>

      {tab === 'kasbon' && list ? (
        <>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter status kasbon">
            {STATUS_OPTIONS.map((s) => {
              const active = status === s
              return (
                <Link
                  key={s}
                  href={href({ ...filters, status: s === 'aktif' ? undefined : s, page: undefined })}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    'inline-flex h-7 items-center rounded-sm border px-2.5 text-sm capitalize',
                    active
                      ? 'border-primary-soft bg-primary-soft font-medium text-primary-ink'
                      : 'border-border bg-surface text-ink hover:border-border-strong hover:bg-surface-2',
                  )}
                >
                  {s === 'semua' ? 'Semua' : s}
                </Link>
              )
            })}
            {pelangganId ? (
              <Link
                href={href({ ...filters, pelanggan: undefined, page: undefined })}
                className="ml-1 inline-flex h-7 items-center gap-1 rounded-sm border border-border bg-surface px-2 text-xs text-ink-muted hover:text-ink"
              >
                Pelanggan terpilih · hapus filter
              </Link>
            ) : null}
          </div>

          <Card padded={0} className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <caption className="sr-only">Daftar kasbon per pelanggan</caption>
                <thead className="bg-surface-2">
                  <tr className="h-[30px]">
                    {[
                      ['PELANGGAN', 'text-left'],
                      ['TELEPON', 'text-left'],
                      ['NOMINAL', 'text-right'],
                      ['SISA', 'text-right'],
                      ['UMUR', 'text-right'],
                      ['JATUH TEMPO', 'text-left'],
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
                          icon="hand-coins"
                          title={
                            status === 'aktif' ? 'Tidak ada kasbon aktif' : 'Tidak ada kasbon'
                          }
                          hint={
                            q || pelangganId
                              ? 'Coba hapus pencarian atau filter.'
                              : 'Kasbon dari penjualan dan kasbon manual muncul di sini.'
                          }
                        />
                      </td>
                    </tr>
                  ) : (
                    list.rows.map((row) => {
                      const pill = STATUS_TONE[row.status]
                      return (
                        <tr
                          key={row.id}
                          className="h-[34px] border-b border-border-subtle last:border-b-0 hover:bg-surface-2"
                        >
                          <td className="px-2">
                            <Link
                              href={`/kasbon/${row.id}`}
                              className="font-medium text-ink hover:text-primary-ink hover:underline"
                            >
                              {row.pelangganNama}
                            </Link>
                          </td>
                          <td className="px-2 whitespace-nowrap text-ink-muted">
                            {row.telepon || '—'}
                          </td>
                          <td className="px-2 text-right tabular-nums">
                            {formatRupiah(row.nominalAwal)}
                          </td>
                          <td className="px-2 text-right font-medium text-ink tabular-nums">
                            {formatRupiah(row.sisa)}
                          </td>
                          <td
                            className={cn(
                              'px-2 text-right tabular-nums',
                              row.umur > 60
                                ? 'font-medium text-danger-ink'
                                : row.umur > 30
                                  ? 'font-medium text-warning-ink'
                                  : 'text-ink-muted',
                            )}
                          >
                            {row.umur} hr
                          </td>
                          <td className="px-2 whitespace-nowrap text-ink-muted">
                            {row.jatuhTempo ? formatTanggal(row.jatuhTempo) : '—'}
                          </td>
                          <td className="px-2">
                            <Badge tone={pill.tone}>{pill.label}</Badge>
                          </td>
                          <td className="px-1 text-right">
                            <div className="flex items-center justify-end gap-1">
                              {row.status === 'aktif' ? (
                                <>
                                  <PaymentModal
                                    kasbonId={row.id}
                                    pelangganNama={row.pelangganNama}
                                    sisa={row.sisa}
                                    tanggal={tanggal}
                                  />
                                  <WriteOffDialog kasbonId={row.id} sisa={row.sisa} />
                                </>
                              ) : (
                                <Link
                                  href={`/kasbon/${row.id}`}
                                  className="inline-flex h-7 items-center rounded-sm px-2 text-xs text-ink-muted hover:bg-surface-2 hover:text-ink"
                                >
                                  Lihat
                                </Link>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex min-h-10 items-center justify-between gap-3 border-t border-border-subtle px-3 py-2">
              <p className="text-xs text-ink-muted">
                {list.total === 0 ? 0 : offset + 1}–{Math.min(offset + PAGE_SIZE, list.total)} dari{' '}
                {list.total} kasbon {status === 'semua' ? '' : status}
              </p>
              <Pager page={page} total={list.total} href={(n) => href({ ...filters, page: String(n) })} />
            </div>
          </Card>
        </>
      ) : null}

      {tab === 'pelanggan' && members ? (
        <Card padded={0} className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-3 py-2">
            <p className="text-xs text-ink-muted">
              {members.total} pelanggan · outstanding hanya dari kasbon aktif
            </p>
            <Link
              href="/member"
              className="inline-flex h-7 items-center rounded-sm px-2 text-xs font-medium text-primary-ink hover:bg-primary-soft"
            >
              Kelola member
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">Ringkasan pelanggan dan kasbon</caption>
              <thead className="bg-surface-2">
                <tr className="h-[30px]">
                  {[
                    ['NAMA', 'text-left'],
                    ['TELEPON', 'text-left'],
                    ['OUTSTANDING', 'text-right'],
                    ['KASBON', 'text-right'],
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
                {members.rows.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <EmptyState
                        compact
                        icon="users"
                        title="Belum ada pelanggan"
                        hint="Tambahkan member lewat kasir atau kasbon manual."
                      />
                    </td>
                  </tr>
                ) : (
                  members.rows.map((m) => {
                    const out = outstanding.find((o) => o.pelangganId === m.id)
                    return (
                      <tr
                        key={m.id}
                        className="h-[34px] border-b border-border-subtle last:border-b-0 hover:bg-surface-2"
                      >
                        <td className="px-2 font-medium text-ink">{m.nama}</td>
                        <td className="px-2 whitespace-nowrap text-ink-muted">
                          {m.telepon || '—'}
                        </td>
                        <td className="px-2 text-right font-medium text-ink tabular-nums">
                          {formatRupiah(out?.totalSisa ?? 0)}
                        </td>
                        <td className="px-2 text-right text-ink-muted tabular-nums">
                          {out?.kasbonCount ?? 0}
                        </td>
                        <td className="px-1 text-right">
                          <Link
                            href={href({ tab: undefined, status: undefined, pelanggan: m.id })}
                            className="inline-flex h-7 items-center rounded-sm px-2 text-xs font-medium text-primary-ink hover:bg-primary-soft"
                          >
                            Lihat kasbon
                          </Link>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="flex min-h-10 items-center justify-between gap-3 border-t border-border-subtle px-3 py-2">
            <p className="text-xs text-ink-muted">
              {members.total === 0 ? 0 : offset + 1}–{Math.min(offset + PAGE_SIZE, members.total)}{' '}
              dari {members.total} pelanggan
            </p>
            <Pager
              page={page}
              total={members.total}
              href={(n) => href({ ...filters, page: String(n) })}
            />
          </div>
        </Card>
      ) : null}
    </div>
  )
}

/** Server-rendered pager: page changes are navigations, not client state. */
function Pager({
  page,
  total,
  href,
}: {
  page: number
  total: number
  href: (page: number) => string
}) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  return (
    <nav aria-label="Navigasi halaman" className="flex items-center gap-1">
      {page > 1 ? (
        <Link
          href={href(page - 1)}
          aria-label="Halaman sebelumnya"
          className="inline-flex size-7 items-center justify-center rounded-sm border border-border bg-surface text-ink hover:bg-surface-2"
        >
          ‹
        </Link>
      ) : (
        <span className="inline-flex size-7 items-center justify-center rounded-sm border border-border text-ink-subtle opacity-45">
          ‹
        </span>
      )}
      <span className="min-w-12 text-center text-xs text-ink-muted tabular-nums">
        {page}/{pages}
      </span>
      {page < pages ? (
        <Link
          href={href(page + 1)}
          aria-label="Halaman berikutnya"
          className="inline-flex size-7 items-center justify-center rounded-sm border border-border bg-surface text-ink hover:bg-surface-2"
        >
          ›
        </Link>
      ) : (
        <span className="inline-flex size-7 items-center justify-center rounded-sm border border-border text-ink-subtle opacity-45">
          ›
        </span>
      )}
    </nav>
  )
}
