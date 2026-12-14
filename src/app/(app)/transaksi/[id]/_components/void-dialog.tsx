'use client'

// Void confirmation (design §6.5, §3.4): a reason ≥ 8 chars plus the typed
// `no_struk`. The server re-verifies both; the dialog only proves intent.
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { voidSale } from '@/app/actions/sales-void'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { formatRupiah } from '@/lib/money'
import type { Metode } from '@/lib/receipt'

export function VoidDialog({
  saleId,
  noStruk,
  jumlahItem,
  total,
  metode,
  kasbonId,
}: {
  saleId: string
  noStruk: string
  jumlahItem: number
  total: number
  metode: Metode
  kasbonId: string | null
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [phrase, setPhrase] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [blocked, setBlocked] = useState(false)

  const reasonOk = reason.trim().length >= 8
  const phraseOk = phrase.trim() === noStruk
  const canConfirm = reasonOk && phraseOk && !pending

  function reset() {
    setReason('')
    setPhrase('')
    setError(null)
    setBlocked(false)
    setPending(false)
  }

  function close() {
    if (pending) return
    reset()
    setOpen(false)
  }

  async function submit() {
    if (!canConfirm) return
    setPending(true)
    setError(null)
    try {
      const res = await voidSale({ id: saleId, alasan: reason, konfirmasi: phrase })
      if (res.ok) {
        reset()
        setOpen(false)
        router.refresh()
        return
      }
      if (res.code === 'SUDAH_VOID') {
        reset()
        setOpen(false)
        router.refresh()
        return
      }
      if (res.code === 'KASBON_SUDAH_DIBAYAR') {
        setBlocked(true)
      }
      setError(res.error)
    } catch {
      setError('Void gagal. Coba lagi.')
    } finally {
      setPending(false)
    }
  }

  const dampak = `${jumlahItem} item kembali ke stok${
    metode === 'tunai' ? ` · kas keluar ${formatRupiah(total)}` : ''
  }`

  return (
    <>
      <Button
        variant="dangerGhost"
        size="md"
        iconLeft={<Icon name="trash" size={14} />}
        onClick={() => {
          reset()
          setOpen(true)
        }}
      >
        Void transaksi
      </Button>

      <Modal
        open={open}
        onClose={close}
        title={blocked ? 'Void tidak bisa dilakukan' : 'Void transaksi?'}
        size={480}
        submitting={pending}
        footer={
          blocked ? (
            <>
              <Button variant="ghost" size="lg" onClick={close}>
                Tutup
              </Button>
              {kasbonId ? (
                <Link
                  href={`/kasbon/${kasbonId}`}
                  className="inline-flex h-10 items-center rounded-sm border border-border bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-2"
                >
                  Buka kasbon
                </Link>
              ) : null}
            </>
          ) : (
            <>
              <Button variant="ghost" size="lg" onClick={close} disabled={pending}>
                Batal
              </Button>
              <Button
                variant="danger"
                size="lg"
                loading={pending}
                disabled={!canConfirm}
                onClick={submit}
              >
                Void transaksi
              </Button>
            </>
          )
        }
      >
        {blocked ? (
          <div role="alert" className="flex flex-col gap-2 text-base text-ink">
            <p>{error}</p>
            <p className="text-xs text-ink-muted">
              Kasbon sudah menerima pembayaran, jadi stok dan kas tidak bisa dikembalikan lewat
              void. Selesaikan dari halaman kasbon.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-base text-ink">
              Void akan membatalkan <span className="font-mono text-sm">{noStruk}</span> dan
              mengembalikan:
            </p>
            <p className="rounded-sm border border-border bg-surface-2 px-3 py-2 text-sm text-ink">
              {dampak}
            </p>

            <Field
              label="Alasan"
              htmlFor="void-alasan"
              required
              error={reason.length > 0 && !reasonOk ? 'Minimal 8 karakter' : undefined}
            >
              <textarea
                id="void-alasan"
                rows={3}
                value={reason}
                disabled={pending}
                placeholder="Contoh: salah input qty"
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-sm border border-border bg-surface px-2 py-1.5 text-base text-ink placeholder:text-ink-subtle hover:border-border-strong focus:border-primary"
              />
            </Field>
            <p aria-live="polite" className="-mt-2 text-2xs text-ink-muted">
              {reason.trim().length}/8 karakter
            </p>

            <Field
              label={`Ketik ${noStruk} untuk konfirmasi`}
              htmlFor="void-konfirmasi"
              error={phrase.length > 0 && !phraseOk ? 'Nomor struk belum cocok' : undefined}
            >
              <Input
                id="void-konfirmasi"
                size={40}
                mono
                value={phrase}
                disabled={pending}
                autoComplete="off"
                onChange={(e) => setPhrase(e.target.value)}
              />
            </Field>

            {error ? (
              <p role="alert" className="text-xs text-danger-ink">
                {error}
              </p>
            ) : null}
          </div>
        )}
      </Modal>
    </>
  )
}
