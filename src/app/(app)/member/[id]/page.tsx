import { requireAccess } from '@/lib/auth'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Money } from '@/components/ui/money'
import { PageHeader } from '@/components/ui/page-header'
import { formatDateTime, formatTanggal } from '@/lib/date'
import { getMember } from '@/lib/pelanggan'
import { METODE_LABEL } from '@/lib/receipt'
import { listMemberSales } from '@/lib/sales-read'
import { cn } from '@/components/ui/cn'
import { formatTelepon } from '../_components/filters'

export const metadata: Metadata = { title: 'Riwayat member' }

type Params = Promise<{ id: string }>

export default async function MemberDetailPage({ params }: { params: Params }) {
  await requireAccess('member')
  const { id } = await params
  const member = await getMember(id)
  if (!member) notFound()
  const sales = await listMemberSales(id)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={member.nama}
        back="/member"
        backLabel="Kembali ke daftar member"
        actions={
          <Badge tone={member.arsip ? 'neutral' : 'success'} size={20}>
            {member.arsip ? 'Arsip' : 'Aktif'}
          </Badge>
        }
      />

      <div className="grid gap-3 [@media(min-width:900px)]:grid-cols-[320px_minmax(0,1fr)] [@media(min-width:900px)]:items-start">
        <Card title="Profil">
          <dl className="flex flex-col gap-2 text-sm">
            <div>
              <dt className="text-xs text-ink-muted">Telepon</dt>
              <dd className="text-ink">{formatTelepon(member.telepon)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Catatan</dt>
              <dd className="whitespace-pre-wrap text-ink">{member.catatan || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Terdaftar</dt>
              <dd className="text-ink">{formatTanggal(member.createdAt.slice(0, 10))}</dd>
            </div>
          </dl>
        </Card>

        <div className="flex min-w-0 flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card title="Kunjungan" padded={16}>
              <p className="text-2xl font-semibold text-ink tabular-nums">{member.kunjungan}</p>
              <p className="text-xs text-ink-muted">transaksi selesai</p>
            </Card>
            <Card title="Total belanja" padded={16}>
              <Money value={member.totalBelanja} size={20} />
              <p className="text-xs text-ink-muted">transaksi selesai</p>
            </Card>
            <Card title="Terakhir" padded={16}>
              <p className="text-sm font-medium text-ink">
                {member.terakhir ? formatDateTime(member.terakhir) : '—'}
              </p>
              <p className="text-xs text-ink-muted">pembelian terakhir</p>
            </Card>
          </div>

          <Card title="Riwayat transaksi" padded={0}>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <caption className="sr-only">Riwayat transaksi {member.nama}</caption>
                <thead className="bg-surface-2">
                  <tr className="h-[var(--thead-h)]">
                    <th scope="col" className={th()}>
                      No. struk
                    </th>
                    <th scope="col" className={th()}>
                      Tanggal
                    </th>
                    <th scope="col" className={th()}>
                      Metode
                    </th>
                    <th scope="col" className={th('right')}>
                      Total
                    </th>
                    <th scope="col" className={th()}>
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sales.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-0">
                        <EmptyState compact icon="receipt" title="Belum ada transaksi" />
                      </td>
                    </tr>
                  ) : (
                    sales.map((s) => (
                      <tr
                        key={s.id}
                        className="h-[var(--row-h)] border-b border-border-subtle last:border-b-0 hover:bg-surface-2"
                      >
                        <td className="px-2 font-mono text-xs whitespace-nowrap">
                          <Link href={`/transaksi/${s.id}`} className="hover:underline">
                            {s.noStruk}
                          </Link>
                        </td>
                        <td className="px-2 whitespace-nowrap text-ink-muted">
                          {formatDateTime(s.createdAt)}
                        </td>
                        <td className="px-2 whitespace-nowrap">{METODE_LABEL[s.metode]}</td>
                        <td
                          className={cn(
                            'px-2 text-right whitespace-nowrap',
                            s.status === 'void' && 'text-ink-muted',
                          )}
                        >
                          <Money value={s.total} tone={s.status === 'void' ? 'strike' : 'default'} />
                        </td>
                        <td className="px-2">
                          <Badge tone={s.status === 'void' ? 'danger' : 'success'}>
                            {s.status === 'void' ? 'Void' : 'Selesai'}
                          </Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

function th(align: 'left' | 'right' = 'left') {
  return cn(
    'px-2 text-2xs font-medium tracking-[0.04em] whitespace-nowrap text-ink-muted uppercase',
    align === 'right' ? 'text-right' : 'text-left',
  )
}
