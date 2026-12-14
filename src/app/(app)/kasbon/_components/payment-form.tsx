'use client'

// `/kasbon/[id]` payment panel (design §6.14). Always visible while the kasbon
// is `aktif`; the date is the business date (amendment: never user-picked).
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { payKasbon } from '@/app/actions/kasbon'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { formatRupiah, parseRupiah } from '@/lib/money'

const digits = (n: number): string => formatRupiah(n).replace(/^Rp\s*/, '')

export function PaymentForm({
  kasbonId,
  sisa,
  tanggal,
}: {
  kasbonId: string
  sisa: number
  tanggal: string
}) {
  const router = useRouter()
  const [nominal, setNominal] = useState(digits(sisa))
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<number | null>(null)
  const [pending, setPending] = useState(false)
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

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (invalid || pending) return
    setPending(true)
    setError(null)
    setDone(null)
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
      setNominal(digits(res.data.kasbon.sisa))
      setDone(res.data.kasbon.sisa)
      router.refresh()
    } catch {
      setError('Pembayaran gagal disimpan. Coba lagi.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
      <Field
        label="Nominal"
        htmlFor="bayar-detail-nominal"
        required
        hint={`Sisa kasbon ${formatRupiah(sisa)}`}
        error={invalid ?? undefined}
      >
        <Input
          id="bayar-detail-nominal"
          size={40}
          numeric
          prefix="Rp"
          value={nominal}
          invalid={invalid !== null}
          onChange={(e) => {
            setNominal(e.target.value)
            setDone(null)
          }}
        />
      </Field>

      <Field label="Tanggal" htmlFor="bayar-detail-tanggal">
        <Input id="bayar-detail-tanggal" size={40} readOnly value={tanggal} />
      </Field>

      <p className="flex items-center justify-between gap-2 text-xs text-ink-muted">
        <span id="sisa-setelah">Sisa setelah:</span>
        {/* Static preview: the two live regions here are the save result and the
            error, so this amount never announces (design §9: two per screen). */}
        <span className="font-medium text-ink tabular-nums" aria-describedby="sisa-setelah">
          {formatRupiah(sisaSetelah)}
        </span>
      </p>

      <Button
        type="submit"
        variant="primary"
        size="lg"
        full
        loading={pending}
        disabled={invalid !== null}
      >
        Simpan pembayaran
      </Button>

      <p className="text-xs text-ink-subtle">Masuk ke kas otomatis.</p>

      {done !== null ? (
        <p role="status" className="text-xs font-medium text-success-ink">
          Pembayaran tersimpan. Sisa {formatRupiah(done)}.
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="text-xs text-danger-ink">
          {error}
        </p>
      ) : null}
    </form>
  )
}
