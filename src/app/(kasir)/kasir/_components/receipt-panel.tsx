'use client'

// Post-sale panel (design §6.3, §13.3): replaces the cart body. Amounts come
// from `createSale`'s RETURNING rows, so they match `/struk/[id]` exactly.
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Money } from '@/components/ui/money'
import { ReceiptActions } from '@/components/receipt/receipt-actions'
import { formatDateTime } from '@/lib/date'
import { METODE_LABEL, type ReceiptSale } from '@/lib/receipt'
import type { SaleResult } from '@/lib/sales-checkout'
import type { KasirSettings } from './cart'
import type { MemberLite } from './member-picker'

export type ReceiptPanelProps = {
  sale: SaleResult
  member: MemberLite | null
  settings: KasirSettings
  onNew: () => void
}

export function ReceiptPanel({ sale, member, settings, onNew }: ReceiptPanelProps) {
  const row = sale.sale
  const receipt: ReceiptSale = {
    id: row.id,
    noStruk: row.noStruk,
    tanggal: row.tanggal,
    createdAt: row.createdAt,
    kasir: row.kasir,
    metode: row.metode,
    subtotal: row.subtotal,
    diskon: row.diskon,
    promoNama: row.promoNama,
    promoDiskon: row.promoDiskon,
    ppnPersen: row.ppnPersen,
    ppnNominal: row.ppnNominal,
    total: row.total,
    dibayar: row.dibayar,
    kembalian: row.kembalian,
    member: member ? { nama: member.nama, telepon: member.telepon } : null,
    lines: sale.lines.map((l) => ({
      namaProduk: l.namaProduk,
      qty: l.qty,
      hargaJual: l.hargaJual,
      subtotal: l.subtotal,
    })),
  }

  return (
    <section
      aria-label="Struk transaksi"
      className="flex max-h-[45dvh] min-h-0 min-w-0 flex-col border-t border-border bg-surface lg:max-h-none lg:border-t-0 lg:border-l"
    >
      <header className="flex shrink-0 items-center gap-1.5 border-b border-border-subtle px-3 py-2 text-success-ink">
        <Icon name="check" size={14} />
        <p className="text-xs font-semibold">Transaksi tersimpan</p>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        <p className="font-mono text-xs text-ink">{row.noStruk}</p>
        <p className="mt-0.5 text-xs text-ink-muted">
          {`${formatDateTime(row.createdAt)} · ${METODE_LABEL[row.metode]}`}
        </p>
        {member ? (
          <p className="mt-0.5 truncate text-xs text-ink-muted">
            {member.telepon ? `${member.nama} · ${member.telepon}` : member.nama}
          </p>
        ) : null}

        <ul className="mt-2 border-t border-border-subtle pt-2">
          {sale.lines.map((l) => (
            <li key={l.id} className="flex items-baseline justify-between gap-2 py-0.5">
              <span className="min-w-0 flex-1 truncate text-xs text-ink">
                {`${l.qty}× ${l.namaProduk}`}
              </span>
              <Money value={l.subtotal} size={12} />
            </li>
          ))}
        </ul>

        <dl className="mt-2 flex flex-col gap-0.5 border-t border-border-subtle pt-2">
          {row.diskon > 0 ? (
            <div className="flex items-center justify-between gap-2">
              <dt className="text-xs text-ink-muted">Diskon</dt>
              <dd>
                <Money value={-row.diskon} size={13} />
              </dd>
            </div>
          ) : null}
          {row.promoDiskon > 0 ? (
            <div className="flex items-center justify-between gap-2">
              <dt className="truncate text-xs text-ink-muted">
                {row.promoNama ? `Promo ${row.promoNama}` : 'Promo'}
              </dt>
              <dd>
                <Money value={-row.promoDiskon} size={13} />
              </dd>
            </div>
          ) : null}
          {row.ppnNominal > 0 ? (
            <div className="flex items-center justify-between gap-2">
              <dt className="text-xs text-ink-muted">PPN {row.ppnPersen}%</dt>
              <dd>
                <Money value={row.ppnNominal} size={13} />
              </dd>
            </div>
          ) : null}
          <div className="flex items-baseline justify-between gap-2">
            <dt className="text-sm font-semibold text-ink">Total</dt>
            <dd>
              <Money value={row.total} size={28} />
            </dd>
          </div>
          {row.metode === 'kasbon' ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-xs text-ink-muted">DP</dt>
                <dd>
                  <Money value={row.dibayar} size={13} />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-xs text-ink-muted">Sisa kasbon</dt>
                <dd>
                  <Money value={row.total - row.dibayar} size={13} />
                </dd>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-xs text-ink-muted">Diterima</dt>
                <dd>
                  <Money value={row.dibayar} size={13} />
                </dd>
              </div>
              {row.kembalian > 0 ? (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-xs text-ink-muted">Kembalian</dt>
                  <dd>
                    <Money value={row.kembalian} size={14} tone="positive" />
                  </dd>
                </div>
              ) : null}
            </>
          )}
        </dl>
      </div>

      <div className="shrink-0 border-t border-border-subtle p-3">
        <ReceiptActions sale={receipt} settings={settings} />
        <Button
          variant="primary"
          size="lg"
          full
          className="mt-2 h-10"
          onClick={onNew}
          iconLeft={<kbd className="text-2xs opacity-80">F8</kbd>}
        >
          Transaksi baru
        </Button>
      </div>
    </section>
  )
}
