'use client'

// Discount modal (F4) and the read-only shortcut cheatsheet (?).
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { Tabs } from '@/components/ui/tabs'
import { formatRupiah } from '@/lib/money'
import type { DiskonTipe } from './cart'

export type DiskonModalProps = {
  open: boolean
  onClose: () => void
  subtotal: number
  tipe: DiskonTipe
  input: number
  onSave: (tipe: DiskonTipe, input: number) => void
}

export function DiskonModal(props: DiskonModalProps) {
  // Mounted only while open, so the fields start from the current cart values.
  return props.open ? <DiskonDialog {...props} /> : null
}

function DiskonDialog({ onClose, subtotal, tipe, input, onSave }: Omit<DiskonModalProps, 'open'>) {
  const [mode, setMode] = useState<DiskonTipe>(tipe)
  const [nilai, setNilai] = useState(() => (input > 0 ? String(input) : ''))

  const angka = Math.max(0, Number(nilai.replace(/\D/g, '')) || 0)
  const rupiah = mode === 'persen' ? Math.round((subtotal * angka) / 100) : angka
  const terlaluBesar = rupiah > subtotal
  const persenSalah = mode === 'persen' && angka > 100

  function simpan() {
    if (terlaluBesar || persenSalah) return
    onSave(mode, angka)
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Diskon"
      size={400}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button variant="primary" onClick={simpan} disabled={terlaluBesar || persenSalah}>
            Terapkan diskon
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          simpan()
        }}
      >
        <Tabs
          label="Jenis diskon"
          variant="chip"
          value={mode}
          onChange={(v) => {
            setMode(v as DiskonTipe)
            setNilai('')
          }}
          items={[
            { value: 'nominal', label: 'Nominal' },
            { value: 'persen', label: 'Persen' },
          ]}
        />
        <Field
          label={mode === 'nominal' ? 'Diskon rupiah' : 'Diskon persen'}
          htmlFor="diskon-nilai"
          required
          error={
            persenSalah
              ? 'Diskon persen maksimal 100.'
              : terlaluBesar
                ? `Diskon melebihi subtotal ${formatRupiah(subtotal)}`
                : undefined
          }
          hint={mode === 'persen' ? `= ${formatRupiah(rupiah)}` : `Subtotal ${formatRupiah(subtotal)}`}
        >
          <Input
            id="diskon-nilai"
            size={40}
            autoFocus
            numeric
            value={nilai}
            suffix={mode === 'persen' ? '%' : undefined}
            prefix={mode === 'nominal' ? 'Rp' : undefined}
            invalid={terlaluBesar || persenSalah}
            onChange={(e) => setNilai(e.target.value.replace(/\D/g, ''))}
          />
        </Field>
      </form>
    </Modal>
  )
}

const SHORTCUTS: [string, string][] = [
  ['/', 'Fokus dan pilih kolom cari'],
  ['F2', 'Buka pembayaran'],
  ['F4', 'Buka diskon'],
  ['F8', 'Transaksi baru setelah struk'],
  ['Esc', 'Tutup dialog / bersihkan pencarian'],
  ['Enter', 'Tambah hasil teratas / simpan pembayaran'],
  ['↑ ↓', 'Pindah fokus antar produk'],
  ['+ / −', 'Tambah / kurangi qty baris keranjang'],
  ['Delete', 'Hapus baris keranjang'],
  ['?', 'Buka daftar pintasan ini'],
]

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Pintasan papan tombol" size={320}>
      <dl className="flex flex-col gap-2">
        {SHORTCUTS.map(([kunci, arti]) => (
          <div key={kunci} className="flex items-center gap-3">
            <dt className="w-16 shrink-0">
              <kbd className="inline-flex h-6 min-w-8 items-center justify-center rounded-sm bg-surface-2 px-1.5 font-sans text-2xs text-ink">
                {kunci}
              </kbd>
            </dt>
            <dd className="text-sm text-ink">{arti}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-ink-muted">Setiap pintasan juga punya tombol yang terlihat.</p>
    </Modal>
  )
}
