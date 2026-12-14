'use client'

// Write-off dialog (design §6.14): reason ≥8 chars + the sisa typed back, so a
// mis-click cannot erase a debt. No kas row is posted; the copy says so.
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { writeOffKasbon } from '@/app/actions/kasbon'
import { Button, type ButtonVariant } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { formatRupiah, parseRupiah } from '@/lib/money'

export function WriteOffDialog({
  kasbonId,
  sisa,
  label = 'Hapuskan',
  variant = 'dangerGhost',
}: {
  kasbonId: string
  sisa: number
  label?: string
  variant?: ButtonVariant
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [alasan, setAlasan] = useState('')
  const [phrase, setPhrase] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const reasonOk = alasan.trim().length >= 8
  const phraseOk = parseRupiah(phrase) === sisa
  const canConfirm = reasonOk && phraseOk && !pending

  function close() {
    if (pending) return
    setOpen(false)
    setAlasan('')
    setPhrase('')
    setError(null)
  }

  async function submit() {
    if (!canConfirm) return
    setPending(true)
    setError(null)
    try {
      const res = await writeOffKasbon({ kasbonId, alasan: alasan.trim() })
      if (!res.ok) {
        setError(res.error)
        return
      }
      setOpen(false)
      setAlasan('')
      setPhrase('')
      router.refresh()
    } catch {
      setError('Penghapusan gagal. Coba lagi.')
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <Button size="sm" variant={variant} onClick={() => setOpen(true)}>
        {label}
      </Button>

      <Modal
        open={open}
        onClose={close}
        title="Hapuskan kasbon"
        size={480}
        submitting={pending}
        footer={
          <>
            <Button variant="ghost" size="lg" disabled={pending} onClick={close}>
              Batal
            </Button>
            <Button
              variant="danger"
              size="lg"
              loading={pending}
              disabled={!canConfirm}
              onClick={submit}
            >
              Hapuskan kasbon
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-base text-ink">
            Kasbon dihapuskan tanpa mencatat uang masuk. Sisa {formatRupiah(sisa)} tidak akan
            menambah kas.
          </p>

          <Field
            label="Alasan"
            htmlFor="hapus-alasan"
            required
            hint="Minimal 8 karakter, mis. “Pelanggan pindah kampung”."
            error={alasan.length > 0 && !reasonOk ? 'Minimal 8 karakter.' : undefined}
          >
            <textarea
              id="hapus-alasan"
              rows={3}
              value={alasan}
              disabled={pending}
              onChange={(e) => setAlasan(e.target.value)}
              className="w-full rounded-sm border border-border bg-surface px-2 py-1.5 text-base text-ink placeholder:text-ink-subtle hover:border-border-strong focus:border-primary"
            />
          </Field>

          <Field
            label={`Ketik ${formatRupiah(sisa)} untuk konfirmasi`}
            htmlFor="hapus-frasa"
            error={phrase.length > 0 && !phraseOk ? 'Nominal belum cocok.' : undefined}
          >
            <Input
              id="hapus-frasa"
              size={40}
              mono
              value={phrase}
              disabled={pending}
              onChange={(e) => setPhrase(e.target.value)}
            />
          </Field>

          {error ? (
            <p role="alert" className="text-xs text-danger-ink">
              {error}
            </p>
          ) : null}
        </div>
      </Modal>
    </>
  )
}
