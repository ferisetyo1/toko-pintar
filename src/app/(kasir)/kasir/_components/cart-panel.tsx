'use client'

// The 340px cart column: header, scrolling body, totals, sticky pay bar.
// Both scroll regions carry `min-h-0` so cart growth never moves the grid.
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Modal } from '@/components/ui/modal'
import { Money } from '@/components/ui/money'
import { QtyStepper } from '@/components/ui/qty-stepper'
import { cn } from '@/components/ui/cn'
import type { CartState, CartTotals, KasirSettings, Pajak } from './cart'
import { MemberPicker, type MemberLite } from './member-picker'

export type CartPanelProps = {
  cart: CartState
  totals: CartTotals
  pajak: Pajak
  settings: KasirSettings
  member: MemberLite | null
  pending: boolean
  onMember: (member: MemberLite | null) => void
  onQty: (produkId: string, qty: number) => void
  onRemove: (produkId: string) => void
  onClear: () => void
  onBayar: () => void
  onDiskon: () => void
}

export function CartPanel({
  cart,
  totals,
  pajak,
  settings,
  member,
  pending,
  onMember,
  onQty,
  onRemove,
  onClear,
  onBayar,
  onDiskon,
}: CartPanelProps) {
  const [confirmClear, setConfirmClear] = useState(false)
  const kosong = cart.lines.length === 0

  return (
    <section
      aria-label="Keranjang"
      className="flex max-h-[45dvh] min-h-0 min-w-0 flex-col border-t border-border bg-surface lg:max-h-none lg:border-t-0 lg:border-l"
    >
      <header className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-border-subtle px-3">
        <p className="text-xs font-semibold text-ink">{totals.itemCount} item</p>
        <Button
          variant="ghost"
          size="sm"
          disabled={kosong || pending}
          onClick={() => (cart.lines.length >= 5 ? setConfirmClear(true) : onClear())}
        >
          Kosongkan
        </Button>
      </header>

      <div className="shrink-0 border-b border-border-subtle px-3 py-2">
        <MemberPicker value={member} onChange={onMember} disabled={pending} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* Line shortcuts (+ / - / Delete) ride on the whole list, so the row
            itself is not a tab stop: the tab path stays −, qty, + (design §8.1). */}
        {kosong ? (
          <div className="flex h-full flex-col items-center justify-center gap-1 px-6 py-8 text-center">
            <Icon name="shopping-cart" size={20} className="text-ink-subtle" />
            <p className="text-base text-ink">Keranjang kosong</p>
            <p className="text-xs text-ink-muted">Scan atau ketik nama produk</p>
          </div>
        ) : (
          <ul
            onKeyDown={(e) => {
              const li = (e.target as HTMLElement).closest<HTMLElement>('li[data-produk]')
              if (!li) return
              const produkId = li.dataset.produk as string
              const qty = Number(li.dataset.qty)
              if (e.key === '+' || e.key === '=') {
                e.preventDefault()
                onQty(produkId, qty + 1)
              } else if (e.key === '-') {
                e.preventDefault()
                onQty(produkId, qty - 1)
              } else if (e.key === 'Delete' || e.key === 'Backspace') {
                e.preventDefault()
                onRemove(produkId)
              }
            }}
          >
            {cart.lines.map((line) => (
              <li
                key={line.produkId}
                data-produk={line.produkId}
                data-qty={line.qty}
                aria-label={`${line.nama}, ${line.qty} ${line.satuan}`}
                className="flex min-h-14 flex-col justify-center gap-0.5 border-b border-border-subtle px-3 py-2"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{line.nama}</p>
                  <Money value={line.hargaJual * line.qty} size={13} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-ink-muted tabular-nums">
                    {`Rp ${line.hargaJual.toLocaleString('id-ID')} × ${line.qty}`}
                  </p>
                  <QtyStepper
                    value={line.qty}
                    min={1}
                    max={settings.izinkanStokMinus ? undefined : Math.max(line.stok, line.qty)}
                    removeAtMin
                    onRemove={() => onRemove(line.produkId)}
                    onChange={(qty) => onQty(line.produkId, qty)}
                    disabled={pending}
                    label={line.nama}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <CartTotal total={totals.total} />

      <div className="shrink-0 border-t border-border-subtle bg-surface px-3 pt-2 pb-2">
        <dl className="flex flex-col gap-0.5 pb-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-ink-muted">Subtotal</dt>
            <dd>
              <Money value={totals.subtotal} size={13} />
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-ink-muted">
              <button
                type="button"
                onClick={onDiskon}
                disabled={kosong || pending}
                className="inline-flex items-center gap-1 rounded-sm text-ink-muted underline decoration-border-strong decoration-dashed underline-offset-4 hover:text-ink disabled:opacity-45"
              >
                Diskon
                {totals.diskon > 0 ? <Money value={-totals.diskon} size={13} /> : null}
              </button>
            </dt>
            <dd className="flex items-center gap-1.5">
              <kbd className="text-2xs text-ink-subtle">F4</kbd>
            </dd>
          </div>
          {pajak.ppnAktif && pajak.ppnPersen > 0 ? (
            <div className="flex items-center justify-between gap-2">
              <dt className="text-ink-muted">PPN {pajak.ppnPersen}%</dt>
              <dd>
                <Money value={totals.ppnNominal} size={13} />
              </dd>
            </div>
          ) : null}
          <div className="flex items-baseline justify-between gap-2 pt-1">
            <dt className="text-2xs font-semibold tracking-[0.04em] text-ink-muted">TOTAL</dt>
            <dd>
              <Money value={totals.total} size={28} />
            </dd>
          </div>
        </dl>

        <button
          type="button"
          disabled={kosong || pending}
          aria-describedby={kosong ? 'bayar-kosong' : undefined}
          onClick={onBayar}
          className={cn(
            'flex h-14 w-full items-center gap-2 rounded-sm border border-primary bg-primary px-3 text-ink-inverse',
            'transition-colors duration-[120ms] ease-out hover:border-primary-hover hover:bg-primary-hover',
            'disabled:cursor-not-allowed disabled:opacity-40',
          )}
        >
          <kbd className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-sm bg-surface-2 px-1 font-sans text-2xs text-ink">
            F2
          </kbd>
          <span className="text-base font-semibold">Bayar</span>
          <span className="ml-auto text-base font-semibold tabular-nums">
            {`Rp ${totals.total.toLocaleString('id-ID')}`}
          </span>
        </button>
        <p id="bayar-kosong" className={cn('pt-1 text-2xs text-ink-muted', !kosong && 'sr-only')}>
          Keranjang kosong
        </p>
      </div>

      <Modal
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Kosongkan keranjang?"
        size={400}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmClear(false)}>
              Batal
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setConfirmClear(false)
                onClear()
              }}
            >
              Kosongkan {cart.lines.length} item
            </Button>
          </>
        }
      >
        <p className="text-base text-ink">
          {`Kosongkan ${cart.lines.length} item? Baris dihapus tanpa konfirmasi lagi.`}
        </p>
      </Modal>
    </section>
  )
}

/** Debounced 300ms so a fast qty tap does not spam the live region. */
function CartTotal({ total }: { total: number }) {
  const [announced, setAnnounced] = useState(total)

  useEffect(() => {
    const t = setTimeout(() => setAnnounced(total), 300)
    return () => clearTimeout(t)
  }, [total])

  return (
    <p aria-live="polite" className="sr-only">
      {`Total Rp ${announced.toLocaleString('id-ID')}`}
    </p>
  )
}
