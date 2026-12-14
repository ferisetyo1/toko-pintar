'use client'

// Payment sheet (design §6.3): method, tender, live kembalian, kasbon member.
// The idempotency key arrives from the register (generated when the sheet opens)
// and is reused by every retry of this submission.
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { Money } from '@/components/ui/money'
import { Tabs } from '@/components/ui/tabs'
import { cn } from '@/components/ui/cn'
import { formatRupiah } from '@/lib/money'
import { METODE, METODE_LABEL, type Metode } from '@/lib/receipt'
import type { CartTotals } from './cart'
import { MemberPicker, type MemberLite } from './member-picker'

const CEPAT = [20_000, 50_000, 100_000] as const

export type PaymentSheetProps = {
  open: boolean
  onClose: () => void
  totals: CartTotals
  member: MemberLite | null
  onMember: (member: MemberLite | null) => void
  pending: boolean
  error: string | null
  onSubmit: (i: { metode: Metode; dibayar: number; pelangganId: string | null }) => void
}

const digit = (v: string): number => Number(v.replace(/\D/g, '') || 0)

export function PaymentSheet(props: PaymentSheetProps) {
  // Mounted only while open: the tender fields must start from this cart's total.
  return props.open ? <PaymentForm {...props} /> : null
}

function PaymentForm({
  onClose,
  totals,
  member,
  onMember,
  pending,
  error,
  onSubmit,
}: Omit<PaymentSheetProps, 'open'>) {
  const [metode, setMetode] = useState<Metode>('tunai')
  const [tender, setTender] = useState(() => String(totals.total))
  const [dp, setDp] = useState('0')

  const total = totals.total
  const tunai = digit(tender)
  const kasbonDp = digit(dp)
  const kurang = metode === 'tunai' ? total - tunai : 0
  const kembalian = metode === 'tunai' ? tunai - total : 0
  const dpTerlaluBesar = metode === 'kasbon' && kasbonDp > total
  const butuhMember = metode === 'kasbon' && !member
  const bisaSimpan =
    !pending && !butuhMember && !dpTerlaluBesar && (metode !== 'tunai' || (tunai >= total && total >= 0))

  const alasan = butuhMember
    ? 'Pilih member untuk kasbon'
    : kurang > 0
      ? `Diterima kurang ${formatRupiah(kurang)} dari total.`
      : dpTerlaluBesar
        ? `DP melebihi total ${formatRupiah(total)}.`
        : null

  function simpan() {
    if (!bisaSimpan) return
    // A member is optional on every sale, not only on kasbon (spec §9.4).
    const pelangganId = member?.id ?? null
    if (metode === 'tunai') onSubmit({ metode, dibayar: tunai, pelangganId })
    else if (metode === 'kasbon') onSubmit({ metode, dibayar: kasbonDp, pelangganId })
    else onSubmit({ metode, dibayar: total, pelangganId })
  }

  return (
    <Modal open onClose={onClose} title="Pembayaran" size={440} submitting={pending}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          simpan()
        }}
      >
        <div className="flex flex-col gap-1">
          <p className="text-2xs tracking-[0.04em] text-ink-muted">Metode</p>
          <Tabs
            label="Metode pembayaran"
            variant="chip"
            value={metode}
            onChange={(v) => setMetode(v as Metode)}
            items={METODE.map((m) => ({ value: m, label: METODE_LABEL[m] }))}
          />
        </div>

        <div className="flex items-baseline justify-between gap-2 border-t border-border-subtle pt-3">
          <p className="text-base text-ink">{metode === 'kasbon' ? 'Sisa kasbon' : 'Total'}</p>
          <Money value={total - (metode === 'kasbon' ? kasbonDp : 0)} size={16} />
        </div>

        {metode === 'tunai' ? (
          <>
            <label htmlFor="bayar-tender" className="text-2xs tracking-[0.04em] text-ink-muted">
              Diterima
            </label>
            <Input
              id="bayar-tender"
              size={40}
              autoFocus
              numeric
              value={tender === '' ? '' : Number(tender).toLocaleString('id-ID')}
              prefix="Rp"
              invalid={kurang > 0}
              disabled={pending}
              onChange={(e) => setTender(e.target.value.replace(/\D/g, ''))}
            />
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={pending}
                onClick={() => setTender(String(total))}
                className="inline-flex h-7 items-center rounded-sm border border-border bg-surface px-2 text-xs text-ink hover:border-border-strong hover:bg-surface-2 disabled:opacity-45"
              >
                Uang pas
              </button>
              {CEPAT.map((nilai) => (
                <button
                  key={nilai}
                  type="button"
                  disabled={pending || nilai < total}
                  onClick={() => setTender(String(nilai))}
                  className="inline-flex h-7 items-center rounded-sm border border-border bg-surface px-2 text-xs text-ink hover:border-border-strong hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {nilai.toLocaleString('id-ID')}
                </button>
              ))}
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-xs text-ink-muted">Kembalian</p>
              <span className={cn(kembalian > 0 ? 'text-success-ink' : 'text-ink-muted')}>
                <Money value={Math.max(0, kembalian)} size={kembalian > 0 ? 28 : 20} tone={kembalian > 0 ? 'positive' : 'muted'} />
              </span>
            </div>
          </>
        ) : metode === 'kasbon' ? (
          <>
            <div className="flex flex-col gap-1">
              <p className="text-2xs tracking-[0.04em] text-ink-muted">Pelanggan</p>
              <MemberPicker value={member} onChange={onMember} disabled={pending} compact />
            </div>
            <label htmlFor="bayar-dp" className="text-2xs tracking-[0.04em] text-ink-muted">
              DP (boleh 0)
            </label>
            <div className="flex items-center gap-1.5">
              <Input
                id="bayar-dp"
                size={40}
                numeric
                value={dp === '' ? '' : Number(dp).toLocaleString('id-ID')}
                prefix="Rp"
                invalid={dpTerlaluBesar}
                disabled={pending}
                onChange={(e) => setDp(e.target.value.replace(/\D/g, ''))}
              />
              <Button variant="secondary" size="lg" disabled={pending} onClick={() => setDp(String(total))}>
                Uang pas
              </Button>
            </div>
          </>
        ) : (
          <div className="flex items-baseline justify-between gap-2 border-t border-border-subtle pt-2">
            <p className="text-xs text-ink-muted">Diterima</p>
            <Money value={total} size={14} />
          </div>
        )}

        {alasan ? (
          <p role="alert" className="text-xs text-danger-ink">
            {alasan}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-xs text-danger-ink">
            {error}
          </p>
        ) : null}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          full
          loading={pending}
          disabled={!bisaSimpan}
          className="mt-1 h-10"
        >
          {pending ? 'Menyimpan…' : 'Simpan & cetak struk'}
        </Button>
      </form>
    </Modal>
  )
}
