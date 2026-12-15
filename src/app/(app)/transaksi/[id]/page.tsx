import { requireAccess, requireSession } from '@/lib/auth'
import { can } from '@/lib/roles'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Badge, type BadgeTone } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Icon } from '@/components/ui/icon'
import { Money } from '@/components/ui/money'
import { ReceiptActions } from '@/components/receipt/receipt-actions'
import { formatDateTime, formatTanggal } from '@/lib/date'
import { formatRupiah } from '@/lib/money'
import { METODE_LABEL } from '@/lib/receipt'
import { getReceipt, getSaleDetail } from '@/lib/sales-read'
import { VoidDialog } from './_components/void-dialog'

export const metadata: Metadata = { title: 'Detail transaksi' }

const KASBON_TONE: Record<string, { tone: BadgeTone; label: string }> = {
  aktif: { tone: 'primary', label: 'Aktif' },
  lunas: { tone: 'success', label: 'Lunas' },
  dihapuskan: { tone: 'danger', label: 'Dihapuskan' },
  batal: { tone: 'neutral', label: 'Batal' },
}

export default async function TransaksiDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requireAccess('transaksi')
  const user = await requireSession()
  const { id } = await params
  const [sale, receipt] = await Promise.all([getSaleDetail(id), getReceipt(id)])
  if (!sale) notFound()

  const voided = sale.status === 'void'
  const labaKotor =
    sale.total - sale.lines.reduce((acc, l) => acc + l.hargaModal * l.qty, 0)
  const kasbonPill = sale.kasbon ? KASBON_TONE[sale.kasbon.status] : null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-h-14 flex-wrap items-center gap-3 py-3">
        <Link
          href="/transaksi"
          aria-label="Kembali ke daftar transaksi"
          className="inline-flex items-center rounded-sm text-sm text-ink-muted hover:text-ink"
        >
          <Icon name="chevron-left" size={16} />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-mono text-lg font-semibold text-ink">{sale.noStruk}</h1>
          <p className="truncate text-xs text-ink-muted">
            {`${formatDateTime(sale.createdAt)} · Kasir ${sale.kasir} · ${METODE_LABEL[sale.metode]}`}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Badge tone={voided ? 'danger' : 'success'} size={20}>
            {voided ? 'Void' : 'Selesai'}
          </Badge>
          <Link
            href={`/struk/${sale.id}`}
            className="inline-flex h-8 items-center gap-1 rounded-sm border border-border bg-surface px-3 text-sm font-medium text-ink hover:border-border-strong hover:bg-surface-2"
          >
            <Icon name="printer" size={14} />
            Cetak
          </Link>
          {voided || !can(user.role, 'transaksi.void') ? null : (
            <VoidDialog
              saleId={sale.id}
              noStruk={sale.noStruk}
              jumlahItem={sale.jumlahItem}
              total={sale.total}
              metode={sale.metode}
              kasbonId={sale.kasbon?.id ?? null}
            />
          )}
        </div>
      </div>

      {voided ? (
        <div role="status" className="rounded-sm border border-danger bg-danger-soft px-3 py-2">
          <p className="text-md font-semibold text-danger-ink">
            Transaksi dibatalkan
            {sale.voidAt ? ` · ${formatDateTime(sale.voidAt)}` : ''}
          </p>
          {sale.voidAlasan ? (
            <p className="mt-0.5 text-xs text-danger-ink">{sale.voidAlasan}</p>
          ) : null}
          <p className="mt-0.5 text-xs text-ink-muted">
            Stok dan kas sudah dikembalikan. Data transaksi ini read-only.
          </p>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-3">
          <Card title="Item" padded={0} className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <caption className="sr-only">Rincian item transaksi</caption>
                <thead className="bg-surface-2">
                  <tr className="h-[30px]">
                    {[
                      ['PRODUK', 'text-left'],
                      ['QTY', 'text-right'],
                      ['HARGA', 'text-right'],
                      ['HPP', 'text-right'],
                      ['SUBTOTAL', 'text-right'],
                    ].map(([label, align]) => (
                      <th
                        key={label}
                        scope="col"
                        className={`px-3 text-2xs font-medium tracking-[0.04em] whitespace-nowrap text-ink-muted uppercase ${align}`}
                      >
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sale.lines.length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <EmptyState compact icon="package" title="Tidak ada item." />
                      </td>
                    </tr>
                  ) : (
                    sale.lines.map((l) => (
                      <tr key={l.id} className="h-[34px] border-b border-border-subtle last:border-b-0">
                        <td className="px-3">
                          <span className="text-ink">{l.namaProduk}</span>
                          <span className="ml-1 font-mono text-2xs text-ink-subtle">{l.sku}</span>
                        </td>
                        <td className="px-3 text-right text-ink tabular-nums">{l.qty}</td>
                        <td className="px-3 text-right tabular-nums">{formatRupiah(l.hargaJual)}</td>
                        <td className="px-3 text-right text-ink tabular-nums">
                          {formatRupiah(l.hargaModal)}
                        </td>
                        <td className="px-3 text-right font-medium text-ink tabular-nums">
                          {formatRupiah(l.subtotal)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <p className="border-t border-border-subtle px-3 py-2 text-xs text-ink-muted">
              HPP dibekukan saat transaksi
            </p>
          </Card>

          {sale.kas ? (
            <Link
              href="/kas"
              className="group flex items-center justify-between gap-3 rounded-md border border-border bg-surface px-3 py-2 transition-colors duration-[120ms] hover:border-border-strong hover:bg-surface-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink">Kas masuk tertaut</p>
                <p className="truncate text-xs text-ink-muted">
                  {`Kas · ${formatTanggal(sale.kas.tanggal)} · ${METODE_LABEL[sale.metode]}`}
                </p>
              </div>
              <span className="flex items-center gap-2">
                <Money value={sale.kas.nominal} />
                <Icon name="chevron-right" size={14} className="text-ink-subtle" />
              </span>
            </Link>
          ) : null}

          {sale.kasbon && kasbonPill ? (
            <Link
              href={`/kasbon/${sale.kasbon.id}`}
              className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface px-3 py-2 transition-colors duration-[120ms] hover:border-border-strong hover:bg-surface-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink">Kasbon tertaut</p>
                <p className="truncate text-xs text-ink-muted">
                  {`Sisa ${formatRupiah(sale.kasbon.sisa)} dari ${formatRupiah(sale.kasbon.nominalAwal)}`}
                </p>
              </div>
              <span className="flex items-center gap-2">
                <Badge tone={kasbonPill.tone}>{kasbonPill.label}</Badge>
                <Icon name="chevron-right" size={14} className="text-ink-subtle" />
              </span>
            </Link>
          ) : null}

          {receipt ? (
            <Card title="Kirim struk" padded={12}>
              <ReceiptActions sale={receipt.sale} settings={receipt.settings} variant="compact" />
            </Card>
          ) : null}
        </div>

        <aside className="lg:sticky lg:top-0">
          <Card title="Ringkasan">
            <dl className="flex flex-col gap-1.5">
              <Baris label="Subtotal">
                <Money value={sale.subtotal} />
              </Baris>
              <Baris label="Diskon">
                <Money value={-sale.diskon} />
              </Baris>
              {sale.promoDiskon > 0 || sale.promoId ? (
                <Baris label={sale.promoNama ? `Promo · ${sale.promoNama}` : 'Promo'}>
                  <Money value={-sale.promoDiskon} />
                </Baris>
              ) : null}
              {sale.ppnPersen > 0 ? (
                <Baris label={`PPN ${sale.ppnPersen}%`}>
                  <Money value={sale.ppnNominal} />
                </Baris>
              ) : null}
              <hr className="my-1 border-border-subtle" />
              <Baris label="Total" strong>
                <Money value={sale.total} size={16} />
              </Baris>
              <Baris label="Diterima">
                <Money value={sale.dibayar} />
              </Baris>
              <Baris label="Kembalian">
                <Money value={sale.kembalian} tone={sale.kembalian > 0 ? 'positive' : 'default'} />
              </Baris>
              {sale.kasbon ? (
                <Baris label="Sisa kasbon">
                  <Money value={sale.kasbon.sisa} />
                </Baris>
              ) : null}
              <hr className="my-1 border-border-subtle" />
              <Baris label="Laba kotor">
                <Money value={labaKotor} tone={labaKotor < 0 ? 'negative' : 'default'} />
              </Baris>
            </dl>
          </Card>
        </aside>
      </div>
    </div>
  )
}

function Baris({
  label,
  strong = false,
  children,
}: {
  label: string
  strong?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className={strong ? 'text-sm font-semibold text-ink' : 'text-xs text-ink-muted'}>
        {label}
      </dt>
      <dd>{children}</dd>
    </div>
  )
}
