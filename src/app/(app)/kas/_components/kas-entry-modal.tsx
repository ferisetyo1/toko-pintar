'use client'

// Manual kas entry. Append-only: no edit affordance exists on purpose; the
// correction path is a new opposite entry (story 70), stated in the toast.
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { addKasEntry } from '@/app/actions/kas'
import { Button } from '@/components/ui/button'
import { cn } from '@/components/ui/cn'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { Select } from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import { RUPIAH_MAKS, formatRupiah, parseRupiah } from '@/lib/money'

type Arah = 'masuk' | 'keluar'

export type KasEntryModalProps = {
  open: boolean
  onClose: () => void
  kategoriMasuk: readonly string[]
  kategoriKeluar: readonly string[]
}

export function KasEntryModal({ open, onClose, kategoriMasuk, kategoriKeluar }: KasEntryModalProps) {
  const router = useRouter()
  const toast = useToast()

  const [arah, setArah] = useState<Arah>('masuk')
  const [kategori, setKategori] = useState<string>(kategoriMasuk[0] ?? 'lainnya')
  const [nominal, setNominal] = useState('')
  const [keterangan, setKeterangan] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [pending, setPending] = useState(false)
  // One key per submission attempt; a retry reuses it so one intent posts once.
  const keyRef = useRef('')

  const options = (arah === 'masuk' ? kategoriMasuk : kategoriKeluar).map((k) => ({
    value: k,
    label: labelKategori(k),
  }))
  const nominalValue = nominal === '' ? null : parseRupiah(nominal)

  function reset() {
    setArah('masuk')
    setKategori(kategoriMasuk[0] ?? 'lainnya')
    setNominal('')
    setKeterangan('')
    setErrors({})
    keyRef.current = ''
  }

  function switchArah(next: Arah) {
    setArah(next)
    setKategori((next === 'masuk' ? kategoriMasuk : kategoriKeluar)[0] ?? 'lainnya')
    setErrors({})
  }

  function close() {
    if (pending) return
    reset()
    onClose()
  }

  async function submit() {
    const fields: Record<string, string> = {}
    if (nominalValue === null || nominalValue <= 0) fields.nominal = 'Nominal wajib lebih dari 0.'
    else if (nominalValue > RUPIAH_MAKS) fields.nominal = 'Nominal terlalu besar.'
    if (!keterangan.trim()) fields.keterangan = 'Keterangan wajib diisi.'
    if (Object.keys(fields).length > 0) {
      setErrors(fields)
      document.getElementById(fields.nominal ? 'kas-nominal' : 'kas-keterangan')?.focus()
      return
    }
    if (!keyRef.current) keyRef.current = crypto.randomUUID()

    setPending(true)
    try {
      const res = await addKasEntry({
        arah,
        kategori,
        nominal: nominalValue ?? 0,
        keterangan: keterangan.trim(),
        idempotencyKey: keyRef.current,
      })
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {})
        toast({ tone: 'danger', title: 'Kas gagal dicatat', description: res.error })
        return
      }
      reset()
      onClose()
      router.refresh()
      toast({
        tone: 'success',
        title: 'Kas tercatat',
        description: 'Entri kas tidak bisa diubah. Koreksi dengan entri lawan.',
        duration: 6000,
      })
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title="Catat kas"
      size={440}
      submitting={pending}
      footer={
        <>
          <Button variant="ghost" size="lg" disabled={pending} onClick={close}>
            Batal
          </Button>
          <Button variant="primary" size="lg" loading={pending} onClick={submit}>
            Simpan
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <span className="text-base font-medium text-ink">Arah</span>
          <div role="group" aria-label="Arah" className="flex gap-1">
            {(['masuk', 'keluar'] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={arah === value}
                disabled={pending}
                onClick={() => switchArah(value)}
                className={cn(
                  'h-8 flex-1 rounded-sm border text-sm transition-colors duration-[120ms] ease-out',
                  arah === value
                    ? 'border-primary bg-primary-soft font-medium text-primary-ink'
                    : 'border-border bg-surface text-ink hover:bg-surface-2',
                )}
              >
                {value === 'masuk' ? 'Masuk' : 'Keluar'}
              </button>
            ))}
          </div>
        </div>

        <Field label="Kategori" htmlFor="kas-kategori" required error={errors.kategori}>
          <Select
            id="kas-kategori"
            size={40}
            value={kategori}
            options={options}
            disabled={pending}
            invalid={Boolean(errors.kategori)}
            onChange={(e) => setKategori(e.target.value)}
          />
        </Field>

        <Field
          label="Nominal"
          htmlFor="kas-nominal"
          required
          hint="Rupiah penuh, tanpa desimal."
          error={errors.nominal}
        >
          <Input
            id="kas-nominal"
            size={40}
            inputMode="numeric"
            numeric
            autoComplete="off"
            value={nominal === '' ? '' : formatRupiah(Number(nominal)).replace(/^Rp\s/, '')}
            prefix="Rp"
            disabled={pending}
            invalid={Boolean(errors.nominal)}
            onChange={(e) => setNominal(e.target.value.replace(/\D/g, '').slice(0, 10))}
          />
        </Field>

        <Field
          label="Keterangan"
          htmlFor="kas-keterangan"
          required
          hint="Misal: Listrik Desember, setor ke bank, koreksi hitung."
          error={errors.keterangan}
        >
          <Input
            id="kas-keterangan"
            size={40}
            maxLength={200}
            value={keterangan}
            disabled={pending}
            invalid={Boolean(errors.keterangan)}
            onChange={(e) => setKeterangan(e.target.value)}
          />
        </Field>

        <p className="text-xs text-ink-muted">
          Entri kas tidak bisa diubah setelah disimpan. Koreksi dengan entri lawan.
        </p>
      </div>
    </Modal>
  )
}

export function labelKategori(value: string): string {
  const spaced = value.replace(/_/g, ' ')
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}
