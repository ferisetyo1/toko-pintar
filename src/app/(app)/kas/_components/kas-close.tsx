'use client'

// Tutup buku: one close per business date (the DB unique index is the rule).
// The counted cash is typed here; the confirm dialog only restates the
// difference — no phrase to retype (design §5.7).
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { closeKas } from '@/app/actions/kas'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Money } from '@/components/ui/money'
import { useToast } from '@/components/ui/toast'
import type { KasClosure } from '@/lib/kas'
import { RUPIAH_MAKS, formatRupiah, parseRupiah } from '@/lib/money'

export type KasCloseProps = {
  today: string
  /** Drawer across all time — the same figure the aside shows. */
  saldo: string
  closure: KasClosure | null
}

export function KasClose({ today, saldo, closure }: KasCloseProps) {
  const router = useRouter()
  const toast = useToast()

  const [dihitung, setDihitung] = useState('')
  const [catatan, setCatatan] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)

  const counted = dihitung === '' ? null : parseRupiah(dihitung)
  const selisih = counted === null ? null : counted - Number(saldo)
  const needNote = selisih !== null && selisih !== 0
  const noteOk = !needNote || catatan.trim().length >= 8
  const canClose = counted !== null && counted >= 0 && counted <= RUPIAH_MAKS && noteOk

  async function doClose(): Promise<{ ok: boolean; message?: string }> {
    const res = await closeKas({
      tanggal: today,
      dihitung: counted ?? 0,
      catatan: catatan.trim(),
    })
    if (!res.ok) {
      toast({ tone: 'danger', title: 'Tutup buku gagal', description: res.error })
      // A concurrent close is not a failure of this screen: show the stored card.
      if (res.code === 'SUDAH_DITUTUP') router.refresh()
      return { ok: false, message: res.error }
    }
    setDihitung('')
    setCatatan('')
    router.refresh()
    toast({
      tone: 'success',
      title: 'Buku ditutup',
      description:
        res.data.selisih === '0'
          ? 'Kas cocok dengan hitungan.'
          : `Selisih ${formatRupiah(res.data.selisih)}.`,
    })
    return { ok: true }
  }

  return (
    <Card title="Tutup buku" padded={12}>
      {closure ? (
        <ClosedCard closure={closure} />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs text-ink-muted">Saldo tercatat</span>
            <Money value={saldo} />
          </div>

          <Field
            label="Uang dihitung"
            htmlFor="kas-dihitung"
            required
            error={counted !== null && counted > RUPIAH_MAKS ? 'Nominal terlalu besar.' : undefined}
          >
            <Input
              id="kas-dihitung"
              size={40}
              inputMode="numeric"
              numeric
              autoComplete="off"
              placeholder="0"
              prefix="Rp"
              invalid={counted !== null && counted > RUPIAH_MAKS}
              value={dihitung === '' ? '' : formatRupiah(Number(dihitung)).replace(/^Rp\s/, '')}
              onChange={(e) => setDihitung(e.target.value.replace(/\D/g, '').slice(0, 10))}
            />
          </Field>

          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs text-ink-muted">Selisih</span>
            {selisih === null ? (
              <span className="text-sm text-ink-subtle">—</span>
            ) : selisih === 0 ? (
              <span className="text-sm font-medium text-success-ink">Cocok</span>
            ) : (
              <Money value={selisih} tone={selisih < 0 ? 'negative' : 'positive'} signed />
            )}
          </div>

          {needNote ? (
            <Field
              label="Catatan"
              htmlFor="kas-catatan"
              required
              hint="Minimal 8 karakter saat ada selisih."
              error={
                catatan.length > 0 && !noteOk ? 'Minimal 8 karakter saat ada selisih.' : undefined
              }
            >
              <textarea
                id="kas-catatan"
                rows={2}
                maxLength={200}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                className="w-full rounded-sm border border-border bg-surface px-2 py-1.5 text-sm text-ink placeholder:text-ink-subtle hover:border-border-strong focus:border-primary"
                placeholder="Kenapa ada selisih?"
              />
            </Field>
          ) : null}

          <Button variant="primary" size="lg" full disabled={!canClose} onClick={() => setConfirmOpen(true)}>
            Tutup kas
          </Button>
          <p className="text-2xs text-ink-muted">Satu kali per hari. Tidak bisa dibuka lagi.</p>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Tutup buku hari ini?"
        confirmLabel="Tutup kas"
        tone="primary"
        body={
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs text-ink-muted">Saldo tercatat</span>
              <Money value={saldo} />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs text-ink-muted">Uang dihitung</span>
              <Money value={counted ?? 0} />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs text-ink-muted">Selisih</span>
              {selisih === null ? (
                <span className="text-sm text-ink-subtle">—</span>
              ) : selisih === 0 ? (
                <span className="text-sm font-medium text-success-ink">Cocok</span>
              ) : (
                <Money value={selisih} tone={selisih < 0 ? 'negative' : 'positive'} signed />
              )}
            </div>
            <p className="text-xs text-ink-muted">
              Buku yang sudah ditutup tidak bisa ditutup lagi untuk tanggal yang sama.
            </p>
          </div>
        }
        onConfirm={doClose}
      />
    </Card>
  )
}

function ClosedCard({ closure }: { closure: KasClosure }) {
  const selisih = Number(closure.selisih)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Badge tone="success">Sudah ditutup</Badge>
      </div>
      <p className="text-xs text-ink">Buku hari ini sudah ditutup.</p>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs text-ink-muted">Saldo tercatat</span>
        <Money value={closure.saldoTercatat} />
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs text-ink-muted">Uang dihitung</span>
        <Money value={closure.saldoFisik} />
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs text-ink-muted">Selisih</span>
        <Badge tone={selisih === 0 ? 'success' : 'danger'}>
          {selisih === 0 ? 'Cocok' : formatRupiah(closure.selisih)}
        </Badge>
      </div>
      <details className="rounded-sm border border-border-subtle">
        <summary className="cursor-pointer px-2 py-1.5 text-xs font-medium text-ink">
          Lihat catatan
        </summary>
        <p className="px-2 pb-2 text-xs whitespace-pre-wrap text-ink-muted">
          {closure.catatan || 'Tanpa catatan.'}
        </p>
      </details>
      <Button variant="secondary" size="lg" full disabled>
        Sudah ditutup
      </Button>
    </div>
  )
}

/** Last 7 closes: tanggal, tercatat, dihitung, selisih pill. */
export function KasClosuresTable({ closures }: { closures: KasClosure[] }) {
  return (
    <Card title="7 tutup terakhir" padded={0}>
      {closures.length === 0 ? (
        <EmptyState compact icon="wallet" title="Belum ada tutup buku" />
      ) : (
        <table className="w-full border-collapse text-2xs">
          <caption className="sr-only">Tujuh tutup buku terakhir</caption>
          <thead>
            <tr className="h-7 bg-surface-2 text-ink-muted">
              <th scope="col" className="px-2 text-left font-medium">
                TANGGAL
              </th>
              <th scope="col" className="px-1 text-right font-medium">
                TERCATAT
              </th>
              <th scope="col" className="px-1 text-right font-medium">
                DIHITUNG
              </th>
              <th scope="col" className="px-2 text-right font-medium">
                SELISIH
              </th>
            </tr>
          </thead>
          <tbody>
            {closures.map((row) => {
              const selisih = Number(row.selisih)
              return (
                <tr key={row.id} className="h-7 border-t border-border-subtle">
                  <td className="px-2 text-ink-muted tabular-nums">{formatTanggalRingkas(row.tanggal)}</td>
                  <td className="px-1 text-right text-ink tabular-nums">{angka(row.saldoTercatat)}</td>
                  <td className="px-1 text-right text-ink tabular-nums">{angka(row.saldoFisik)}</td>
                  <td className="px-2 text-right">
                    <Badge tone={selisih === 0 ? 'success' : 'danger'}>
                      {selisih === 0 ? 'cocok' : formatRupiah(row.selisih)}
                    </Badge>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </Card>
  )
}

function angka(value: string): string {
  return formatRupiah(value).replace(/^Rp\s/, '')
}

function formatTanggalRingkas(tanggal: string): string {
  return tanggal.slice(5).split('-').reverse().join('/')
}
