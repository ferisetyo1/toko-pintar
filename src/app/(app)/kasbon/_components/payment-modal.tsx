'use client'

// In-place payment for one kasbon row (design §6.13): nominal prefilled with
// the whole sisa, quick halves, `Sisa setelah` preview and the inline reason
// before the server call. No optimistic rows — the list re-renders from the
// server after the batch commits (§8.4).
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { payKasbon } from '@/app/actions/kasbon'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { formatRupiah, parseRupiah } from '@/lib/money'

const digits = (n: number): string => formatRupiah(n).replace(/^Rp\s*/, '')

export function PaymentModal({
  kasbonId,
  pelangganNama,
  sisa,
  tanggal,
}: {
  kasbonId: string
  pelangganNama: string
  sisa: number
  /** Business date, already formatted ("14 Des 2026") — never user-picked. */
  tanggal: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [nominal, setNominal] = useState(digits(sisa))
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  /** `sisa` after the committed payment; null until one succeeds. */
  const [done, setDone] = useState<number | null>(null)
  const keyRef = useRef<string | null>(null)

  const parsed = parseRupiah(nominal)
  const invalid =
    parsed === null
      ? 'Nominal tidak valid.'
      : parsed <= 0
        ? 'Nominal harus lebih dari 0.'
        : parsed > sisa
          ? `Nominal melebihi sisa ${formatRupiah(sisa)}.`
          : null
  const sisaSetelah = parsed !== null && parsed > 0 && parsed <= sisa ? sisa - parsed : sisa

  function start() {
    setNominal(digits(sisa))
    setError(null)
    setDone(null)
    keyRef.current = null
    setOpen(true)
  }

  function close() {
    if (pending) return
    setOpen(false)
  }

  async function submit() {
    if (invalid || pending) return
    setPending(true)
    setError(null)
    // One key per submission, reused on retry of the same intent.
    keyRef.current ??= crypto.randomUUID()
    try {
      const res = await payKasbon({
        kasbonId,
        nominal,
        keterangan: '',
        idempotencyKey: keyRef.current,
      })
      if (!res.ok) {
        setError(res.error)
        return
      }
      keyRef.current = null
      setDone(res.data.kasbon.sisa)
      router.refresh()
    } catch {
      setError('Pembayaran gagal disimpan. Coba lagi.')
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <Button size="sm" onClick={start}>
        Bayar
      </Button>

      <Modal
        open={open}
        onClose={close}
        title={`Bayar kasbon · ${pelangganNama}`}
        size={400}
        submitting={pending}
        footer={
          done !== null ? (
            <Button variant="primary" size="lg" onClick={close}>
              Tutup
            </Button>
          ) : (
            <>
              <Button variant="ghost" size="lg" disabled={pending} onClick={close}>
                Batal
              </Button>
              <Button
                variant="primary"
                size="lg"
                loading={pending}
                disabled={invalid !== null}
                onClick={submit}
              >
                Simpan pembayaran
              </Button>
            </>
          )
        }
      >
        {done !== null ? (
          <div className="flex flex-col gap-1 py-2" role="status">
            <p className="text-md font-semibold text-success-ink">Pembayaran tersimpan</p>
            <p className="text-base text-ink-muted">
              Sisa kasbon sekarang {formatRupiah(done)}. Kas bertambah otomatis.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <Field
              label="Nominal"
              htmlFor="bayar-nominal"
              required
              hint={`Sisa kasbon ${formatRupiah(sisa)}`}
              error={error ?? invalid ?? undefined}
            >
              <Input
                id="bayar-nominal"
                size={40}
                numeric
                value={nominal}
                prefix="Rp"
                invalid={invalid !== null || error !== null}
                onChange={(e) => {
                  setNominal(e.target.value)
                  setError(null)
                }}
              />
            </Field>

            <div className="flex items-center gap-1">
              <Button
                size="sm"
                onClick={() => setNominal(digits(Math.max(1, Math.floor(sisa / 2))))}
              >
                Setengah
              </Button>
              <Button size="sm" onClick={() => setNominal(digits(sisa))}>
                Lunas
              </Button>
            </div>

            <p className="flex items-center justify-between gap-2 text-xs text-ink-muted">
              <span>Tanggal {tanggal}</span>
              <span aria-live="polite" aria-atomic="true">
                Sisa setelah: <MoneyInline value={sisaSetelah} />
              </span>
            </p>
            <p className="text-xs text-ink-subtle">Masuk ke kas otomatis.</p>
          </div>
        )}
      </Modal>
    </>
  )
}

/** Local money text so the preview never drops below the 4.5:1 muted rule. */
function MoneyInline({ value }: { value: number }) {
  return <span className="font-medium text-ink tabular-nums">{formatRupiah(value)}</span>
}
