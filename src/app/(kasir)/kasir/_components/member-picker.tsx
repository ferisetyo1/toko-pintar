'use client'

// Member picker (design §13.2): a 320px popover, not a modal. A member is a
// `pelanggan` row; `sales.pelanggan_id` is the only link.
import { useEffect, useRef, useState } from 'react'
import { addCustomer } from '@/app/actions/pelanggan'
import { cariMember } from '@/app/actions/sales-checkout'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'

export interface MemberLite {
  id: string
  nama: string
  telepon: string
  totalBelanja?: string
}

export type MemberPickerProps = {
  value: MemberLite | null
  onChange: (member: MemberLite | null) => void
  disabled?: boolean
  /** Rendered inside the payment sheet: same control, full width, no label. */
  compact?: boolean
}

export function MemberPicker({ value, onChange, disabled = false, compact = false }: MemberPickerProps) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<MemberLite[]>([])
  const [loading, setLoading] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([])

  useEffect(() => {
    if (!open) return
    let active = true
    const t = setTimeout(() => {
      setLoading(true)
      void cariMember(q).then((result) => {
        if (!active) return
        setRows(result)
        setLoading(false)
      })
    }, 200)
    return () => {
      active = false
      clearTimeout(t)
    }
  }, [open, q])

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      setOpen(false)
      // The popover owns focus while open; hand it back to the trigger.
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  function pilih(member: MemberLite | null) {
    onChange(member)
    setOpen(false)
    setQ('')
    triggerRef.current?.focus()
  }

  function pindah(i: number) {
    rowRefs.current[i]?.focus()
  }

  return (
    <div className="relative min-w-0" ref={rootRef}>
      {!compact ? <p className="mb-1 text-2xs tracking-[0.04em] text-ink-muted">Member</p> : null}
      {value ? (
        <div className="flex h-7 min-w-0 items-center gap-1 rounded-sm border border-border bg-surface-2 px-2">
          <span className="min-w-0 flex-1 truncate text-xs font-medium text-ink">{value.nama}</span>
          {value.telepon ? (
            <span className="shrink-0 text-2xs text-ink-muted">{value.telepon}</span>
          ) : null}
          <button
            type="button"
            aria-label="Tanpa member"
            ref={triggerRef}
            disabled={disabled}
            onClick={() => onChange(null)}
            className="inline-flex size-5 shrink-0 items-center justify-center rounded-sm text-ink-muted hover:bg-surface-3 hover:text-ink disabled:opacity-45"
          >
            <Icon name="x" size={14} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          ref={triggerRef}
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex h-7 w-full min-w-0 items-center gap-1 rounded-sm border border-border bg-surface px-2 text-left text-xs text-ink-muted hover:border-border-strong disabled:opacity-45"
        >
          <Icon name="users" size={14} className="shrink-0" />
          <span className="min-w-0 flex-1 truncate">Tanpa member</span>
          <Icon name="chevron-down" size={14} className="shrink-0" />
        </button>
      )}

      {open ? (
        <div
          role="dialog"
          aria-label="Pilih member"
          className="absolute top-full left-0 z-40 mt-1 w-[320px] max-w-full rounded-md border border-border bg-surface shadow-popover"
        >
          <div className="border-b border-border-subtle p-2">
            <Input
              size={32}
              autoFocus
              ref={inputRef}
              value={q}
              placeholder="Cari nama atau telepon"
              aria-label="Cari member"
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && rows[0]) {
                  e.preventDefault()
                  pilih(rows[0])
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault()
                  pindah(0)
                }
              }}
            />
          </div>
          <ul className="max-h-64 overflow-y-auto py-1">
            {rows.map((r, i) => (
              <li key={r.id}>
                <button
                  type="button"
                  ref={(el) => {
                    rowRefs.current[i] = el
                  }}
                  onClick={() => pilih(r)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault()
                      pindah(i + 1)
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault()
                      if (i === 0) inputRef.current?.focus()
                      else pindah(i - 1)
                    }
                  }}
                  className="flex w-full items-center gap-2 px-2 py-1.5 text-left hover:bg-surface-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{r.nama}</span>
                    <span className="block truncate text-2xs text-ink-muted">{r.telepon || '—'}</span>
                  </span>
                  {r.totalBelanja ? (
                    <span className="shrink-0 text-2xs text-ink-muted tabular-nums">
                      {formatRingkas(r.totalBelanja)}
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
            {!loading && rows.length === 0 ? (
              <li className="px-2 py-3 text-xs text-ink-muted">Tidak ada member cocok.</li>
            ) : null}
            {loading ? <li className="px-2 py-3 text-xs text-ink-subtle">Mencari…</li> : null}
          </ul>
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              setAddOpen(true)
            }}
            className="flex h-8 w-full items-center gap-1 border-t border-border-subtle px-2 text-left text-xs font-medium text-primary hover:bg-surface-2"
          >
            <Icon name="plus" size={14} />
            Tambah member baru
          </button>
        </div>
      ) : null}

      {addOpen ? (
        <TambahMember
          onClose={() => setAddOpen(false)}
          onCreated={(member) => {
            onChange(member)
            setAddOpen(false)
          }}
        />
      ) : null}
    </div>
  )
}

function formatRingkas(total: string): string {
  const n = Number(total)
  if (!Number.isFinite(n) || n <= 0) return ''
  return `${Math.round(n / 1000).toLocaleString('id-ID')}rb`
}

function TambahMember({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: (member: MemberLite) => void
}) {
  const [nama, setNama] = useState('')
  const [telepon, setTelepon] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [pending, setPending] = useState(false)

  async function simpan() {
    setPending(true)
    const res = await addCustomer({ nama, telepon })
    setPending(false)
    if (!res.ok) {
      setErrors(res.fieldErrors ?? { nama: res.error })
      return
    }
    onCreated({ id: res.data.id, nama: res.data.nama, telepon: res.data.telepon })
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Tambah member"
      size={400}
      submitting={pending}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Batal
          </Button>
          <Button variant="primary" onClick={simpan} loading={pending}>
            {pending ? 'Menyimpan…' : 'Tambah & pilih'}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          void simpan()
        }}
      >
        <Field label="Nama" htmlFor="member-nama" required error={errors.nama}>
          <Input
            id="member-nama"
            size={40}
            autoFocus
            value={nama}
            maxLength={80}
            onChange={(e) => setNama(e.target.value)}
          />
        </Field>
        <Field
          label="Telepon"
          htmlFor="member-telepon"
          hint="Dipakai untuk kirim struk WhatsApp."
          error={errors.telepon}
        >
          <Input
            id="member-telepon"
            size={40}
            value={telepon}
            inputMode="tel"
            maxLength={25}
            onChange={(e) => setTelepon(e.target.value)}
          />
        </Field>
      </form>
    </Modal>
  )
}
