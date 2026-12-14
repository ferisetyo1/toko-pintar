import { cn } from '@/components/ui/cn'
import { formatRupiah } from '@/lib/money'

/** Fixed sample, not a real sale: no id, no print, no link to `/struk/[id]`. */
const ITEMS = [
  { nama: 'Indomie Goreng', qty: 2, harga: 3500 },
  { nama: 'Aqua 600ml', qty: 1, harga: 3000 },
]
const DISKON = 500
const TUNAI = 20000

export type StrukPreviewProps = {
  namaToko: string
  alamat: string
  telepon: string
  kasir: string
  footer: string
  lebar: '58' | '80'
  ppnAktif: boolean
  ppnPersen: number
  className?: string
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-2', strong && 'text-sm font-semibold')}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  )
}

/** Screen-only 240px (58mm: 200px) white sheet, same shape as `/struk/[id]`. */
export function StrukPreview({
  namaToko,
  alamat,
  telepon,
  kasir,
  footer,
  lebar,
  ppnAktif,
  ppnPersen,
  className,
}: StrukPreviewProps) {
  const subtotal = ITEMS.reduce((sum, item) => sum + item.qty * item.harga, 0)
  const ppnNominal = ppnAktif ? Math.round(((subtotal - DISKON) * ppnPersen) / 100) : 0
  const total = subtotal - DISKON + ppnNominal
  const kembalian = TUNAI - total
  const kontak = [alamat, telepon].filter(Boolean).join(' · ')

  return (
    <div
      className={cn(
        'shrink-0 rounded-sm border border-border bg-surface p-3 text-2xs text-ink',
        lebar === '58' ? 'w-[200px]' : 'w-[240px]',
        className,
      )}
      aria-label={`Pratinjau struk ${lebar}mm`}
    >
      <p className="text-center text-xs font-semibold">{namaToko.trim() || 'Nama toko'}</p>
      {kontak ? <p className="mt-0.5 text-center text-ink-muted">{kontak}</p> : null}

      <p className="mt-2 font-mono">TP-20261214-0037</p>
      <p className="text-ink-muted">14 Des 2026 14:32 · Kasir {kasir.trim() || 'pemilik'}</p>

      <div className="my-2 border-t border-dashed border-border-strong" />

      {ITEMS.map((item) => (
        <div key={item.nama} className="mb-1 last:mb-0">
          <p>{item.nama}</p>
          <Row label={`${item.qty} × ${formatRupiah(item.harga)}`} value={formatRupiah(item.qty * item.harga)} />
        </div>
      ))}

      <div className="my-2 border-t border-dashed border-border-strong" />

      <Row label="Subtotal" value={formatRupiah(subtotal)} />
      <Row label="Diskon" value={`−${formatRupiah(DISKON)}`} />
      {ppnAktif ? <Row label={`PPN ${ppnPersen}%`} value={formatRupiah(ppnNominal)} /> : null}
      <Row label="TOTAL" value={formatRupiah(total)} strong />
      <Row label="Tunai" value={formatRupiah(TUNAI)} />
      <Row label="Kembalian" value={formatRupiah(kembalian)} />

      {footer.trim() ? (
        <>
          <div className="my-2 border-t border-dashed border-border-strong" />
          <p className="text-center whitespace-pre-line">{footer.trim()}</p>
        </>
      ) : null}
    </div>
  )
}
