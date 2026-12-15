import { requireAccess } from '@/lib/auth'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PageHeader } from '@/components/ui/page-header'
import { Card } from '@/components/ui/card'
import { Badge, type BadgeTone } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/empty-state'
import { Money } from '@/components/ui/money'
import { businessDate, formatTanggal } from '@/lib/date'
import { formatRupiah } from '@/lib/money'
import { getKasbon, type KasbonStatus } from '@/lib/kasbon'
import { PaymentForm } from '../_components/payment-form'
import { WriteOffDialog } from '../_components/writeoff-dialog'

export const metadata: Metadata = { title: 'Detail kasbon' }

const STATUS_TONE: Record<KasbonStatus, { tone: BadgeTone; label: string }> = {
  aktif: { tone: 'primary', label: 'Aktif' },
  lunas: { tone: 'success', label: 'Lunas' },
  dihapuskan: { tone: 'danger', label: 'Dihapuskan' },
  batal: { tone: 'neutral', label: 'Batal' },
}

export default async function KasbonDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requireAccess('kasbon')
  const { id } = await params
  const kasbon = await getKasbon(id)
  if (!kasbon) notFound()

  const tanggal = formatTanggal(businessDate())
  const pill = STATUS_TONE[kasbon.status]
  const asal = kasbon.saleNoStruk ? `dari penjualan ${kasbon.saleNoStruk}` : 'kasbon manual'
  const jatuhTempo = kasbon.jatuhTempo ? formatTanggal(kasbon.jatuhTempo) : '—'
  const lunasTanggal = kasbon.lastPaymentTanggal
    ? formatTanggal(kasbon.lastPaymentTanggal)
    : formatTanggal(kasbon.createdTanggal)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        back="/kasbon"
        backLabel="Kembali ke daftar kasbon"
        title={kasbon.pelangganNama}
        subtitle={`Dibuat ${formatTanggal(kasbon.createdTanggal)} · ${asal} · jatuh tempo ${jatuhTempo}`}
        actions={
          <>
            <Badge tone={pill.tone} size={20}>
              {pill.label}
            </Badge>
            {kasbon.status === 'aktif' ? (
              <WriteOffDialog kasbonId={kasbon.id} sisa={kasbon.sisa} variant="dangerGhost" />
            ) : null}
          </>
        }
      />

      <Card>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase">
              Nominal
            </dt>
            <dd>
              <Money value={kasbon.nominalAwal} size={28} />
            </dd>
          </div>
          <div>
            <dt className="text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase">
              Dibayar
            </dt>
            <dd>
              <Money value={kasbon.dibayar} size={28} tone="positive" />
            </dd>
          </div>
          <div>
            <dt className="text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase">
              Sisa
            </dt>
            <dd>
              <Money value={kasbon.sisa} size={28} />
            </dd>
          </div>
        </dl>
        {kasbon.telepon ? (
          <p className="mt-2 text-xs text-ink-muted">Telepon {kasbon.telepon}</p>
        ) : null}
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <Card title="Riwayat pembayaran" padded={0} className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">Riwayat pembayaran kasbon</caption>
              <thead className="bg-surface-2">
                <tr className="h-[30px]">
                  <th
                    scope="col"
                    className="px-3 text-left text-2xs font-medium tracking-[0.04em] whitespace-nowrap text-ink-muted uppercase"
                  >
                    Tanggal
                  </th>
                  <th
                    scope="col"
                    className="px-3 text-right text-2xs font-medium tracking-[0.04em] whitespace-nowrap text-ink-muted uppercase"
                  >
                    Nominal
                  </th>
                  <th
                    scope="col"
                    className="px-3 text-left text-2xs font-medium tracking-[0.04em] whitespace-nowrap text-ink-muted uppercase"
                  >
                    Kas
                  </th>
                </tr>
              </thead>
              <tbody>
                {kasbon.payments.length === 0 ? (
                  <tr>
                    <td colSpan={3}>
                      <EmptyState compact icon="wallet" title="Belum ada pembayaran." />
                    </td>
                  </tr>
                ) : (
                  kasbon.payments.map((p) => (
                    <tr
                      key={p.id}
                      className="h-[34px] border-b border-border-subtle last:border-b-0"
                    >
                      <td className="px-3 whitespace-nowrap text-ink">{formatTanggal(p.tanggal)}</td>
                      <td className="px-3 text-right font-medium text-ink tabular-nums">
                        {formatRupiah(p.nominal)}
                      </td>
                      <td className="px-3 whitespace-nowrap text-ink-muted">
                        masuk · {p.kasKategori === 'kasbon_pelunasan' ? 'pelunasan' : p.kasKategori}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <aside className="lg:sticky lg:top-0">
          <Card title="Sisa kasbon">
            <p className="text-xl font-semibold text-ink tabular-nums">
              {formatRupiah(kasbon.sisa)}
            </p>
            <p className="text-xs text-ink-muted">
              dari <span className="text-ink tabular-nums">{formatRupiah(kasbon.nominalAwal)}</span>
            </p>

            <hr className="my-3 border-border-subtle" />

            {kasbon.status === 'aktif' ? (
              <>
                {kasbon.keterangan ? (
                  <p className="mb-3 text-xs text-ink-muted">{kasbon.keterangan}</p>
                ) : null}
                <PaymentForm kasbonId={kasbon.id} sisa={kasbon.sisa} tanggal={tanggal} />
              </>
            ) : kasbon.status === 'lunas' ? (
              <div
                role="status"
                className="rounded-sm border border-success bg-success-soft p-3"
              >
                <p className="text-md font-semibold text-success-ink">Lunas {lunasTanggal}</p>
                <p className="mt-0.5 text-xs text-success-ink">
                  Semua pembayaran sudah masuk kas. Kasbon ini read-only.
                </p>
              </div>
            ) : kasbon.status === 'dihapuskan' ? (
              <div className="rounded-sm border border-danger bg-danger-soft p-3">
                <p className="text-md font-semibold text-danger-ink">Dihapuskan</p>
                <p className="mt-0.5 text-xs text-danger-ink">
                  Tanpa mencatat uang masuk. Kas tidak berubah.
                </p>
                {kasbon.keterangan ? (
                  <p className="mt-2 text-xs text-ink">{kasbon.keterangan}</p>
                ) : null}
              </div>
            ) : (
              <div className="rounded-sm border border-border bg-surface-2 p-3">
                <p className="text-md font-semibold text-ink">Kasbon dibatalkan</p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Transaksi sumbernya di-void; tidak ada sisa yang ditagih.
                </p>
              </div>
            )}
          </Card>
        </aside>
      </div>
    </div>
  )
}
