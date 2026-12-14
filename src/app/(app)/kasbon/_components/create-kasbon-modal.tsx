'use client'

// `+ Kasbon manual` (design §6.13): a member is required, no cash moves, no
// sale link. `+ baru` creates a pelanggan through ticket 01's action and selects
// it without leaving the modal.
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { addCustomer } from '@/app/actions/pelanggan'
import { createKasbon } from '@/app/actions/kasbon'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { Select } from '@/components/ui/select'
import { formatRupiah, parseRupiah } from '@/lib/money'

export interface MemberOption {
  id: string
  nama: string
  telepon: string
}

export function CreateKasbonModal({ members }: { members: MemberOption[] }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [list, setList] = useState<MemberOption[]>(members)
  const [q, setQ] = useState('')
  const [memberId, setMemberId] = useState('')
  const [newNama, setNewNama] = useState('')
  const [newTelepon, setNewTelepon] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [nominal, setNominal] = useState('')
  const [keterangan, setKeterangan] = useState('')
  const [jatuhTempo, setJatuhTempo] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const term = q.trim().toLowerCase()
  const filtered = term
    ? list.filter(
        (m) => m.nama.toLowerCase().includes(term) || m.telepon.toLowerCase().includes(term),
      )
    : list
  // Keep the current selection visible even when the search excludes it.
  const options = (() => {
    const base = filtered.map((m) => ({ value: m.id, label: m.telepon ? `${m.nama} · ${m.telepon}` : m.nama }))
    const selected = list.find((m) => m.id === memberId)
    if (selected && !filtered.some((m) => m.id === memberId)) {
      base.unshift({
        value: selected.id,
        label: selected.telepon ? `${selected.nama} · ${selected.telepon}` : selected.nama,
      })
    }
    return base
  })()

  const parsed = parseRupiah(nominal)

  function reset() {
    setQ('')
    setMemberId('')
    setNewNama('')
    setNewTelepon('')
    setAddError(null)
    setNominal('')
    setKeterangan('')
    setJatuhTempo('')
    setErrors({})
    setFormError(null)
  }

  function close() {
    if (pending) return
    setOpen(false)
    reset()
  }

  async function addMember() {
    if (!newNama.trim()) {
      setAddError('Nama wajib diisi.')
      return
    }
    setAdding(true)
    setAddError(null)
    try {
      const res = await addCustomer({ nama: newNama, telepon: newTelepon })
      if (!res.ok) {
        setAddError(res.fieldErrors?.nama ?? res.fieldErrors?.telepon ?? res.error)
        return
      }
      const created: MemberOption = { id: res.data.id, nama: res.data.nama, telepon: res.data.telepon }
      setList((prev) => [...prev, created])
      setMemberId(created.id)
      setNewNama('')
      setNewTelepon('')
      router.refresh()
    } catch {
      setAddError('Pelanggan gagal disimpan. Coba lagi.')
    } finally {
      setAdding(false)
    }
  }

  async function submit() {
    const next: Record<string, string> = {}
    if (!memberId) next.pelangganId = 'Pilih pelanggan.'
    if (parsed === null || parsed <= 0) next.nominal = 'Nominal harus lebih dari 0.'
    if (Object.keys(next).length > 0) {
      setErrors(next)
      setFormError(null)
      document.getElementById(next.pelangganId ? 'kasbon-member' : 'kasbon-nominal')?.focus()
      return
    }
    setErrors({})
    setFormError(null)
    setPending(true)
    try {
      const res = await createKasbon({
        pelangganId: memberId,
        nominal: nominal,
        keterangan,
        jatuhTempo: jatuhTempo || undefined,
      })
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {})
        setFormError(res.error)
        return
      }
      setOpen(false)
      reset()
      router.refresh()
    } catch {
      setFormError('Kasbon gagal disimpan. Coba lagi.')
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <Button
        variant="primary"
        iconLeft={<Icon name="plus" size={14} />}
        onClick={() => setOpen(true)}
      >
        Kasbon manual
      </Button>

      <Modal
        open={open}
        onClose={close}
        title="Kasbon manual"
        size={400}
        submitting={pending}
        footer={
          <>
            <Button variant="ghost" size="lg" disabled={pending} onClick={close}>
              Batal
            </Button>
            <Button variant="primary" size="lg" loading={pending} onClick={submit}>
              Simpan kasbon
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Input
            id="kasbon-member-search"
            size={32}
            value={q}
            placeholder="Cari nama atau telepon…"
            aria-label="Cari pelanggan"
            onChange={(e) => setQ(e.target.value)}
          />
          <Field label="Pelanggan" htmlFor="kasbon-member" required error={errors.pelangganId}>
            <Select
              id="kasbon-member"
              value={memberId}
              placeholder={list.length === 0 ? 'Belum ada pelanggan' : 'Pilih pelanggan'}
              options={options}
              disabled={list.length === 0}
              onChange={(e) => setMemberId(e.target.value)}
            />
          </Field>

          <div className="rounded-sm border border-border-subtle bg-surface-2 p-2">
            <p className="text-xs text-ink-muted">Pelanggan baru</p>
            <div className="mt-1 flex flex-col gap-2 sm:flex-row">
              <Input
                size={32}
                value={newNama}
                placeholder="Nama"
                aria-label="Nama pelanggan baru"
                onChange={(e) => setNewNama(e.target.value)}
              />
              <Input
                size={32}
                value={newTelepon}
                placeholder="Telepon (opsional)"
                aria-label="Telepon pelanggan baru"
                onChange={(e) => setNewTelepon(e.target.value)}
              />
              <Button size="sm" variant="secondary" loading={adding} onClick={addMember}>
                + baru
              </Button>
            </div>
            {addError ? (
              <p role="alert" className="mt-1 text-xs text-danger-ink">
                {addError}
              </p>
            ) : null}
          </div>

          <Field
            label="Nominal"
            htmlFor="kasbon-nominal"
            required
            error={errors.nominal}
            hint={parsed !== null && parsed > 0 ? formatRupiah(parsed) : undefined}
          >
            <Input
              id="kasbon-nominal"
              size={40}
              numeric
              prefix="Rp"
              value={nominal}
              placeholder="0"
              invalid={Boolean(errors.nominal)}
              onChange={(e) => setNominal(e.target.value)}
            />
          </Field>

          <Field label="Keterangan" htmlFor="kasbon-keterangan" error={errors.keterangan}>
            <Input
              id="kasbon-keterangan"
              size={32}
              value={keterangan}
              placeholder="mis. Beras 5 kg"
              onChange={(e) => setKeterangan(e.target.value)}
            />
          </Field>

          <Field label="Jatuh tempo (opsional)" htmlFor="kasbon-jatuh-tempo" error={errors.jatuhTempo}>
            <Input
              id="kasbon-jatuh-tempo"
              size={32}
              type="date"
              value={jatuhTempo}
              onChange={(e) => setJatuhTempo(e.target.value)}
            />
          </Field>

          <p className="text-xs text-ink-muted">
            Kasbon manual tidak mencatat uang masuk. Kas hanya bertambah saat pelanggan membayar.
          </p>
          {formError ? (
            <p role="alert" className="text-xs text-danger-ink">
              {formError}
            </p>
          ) : null}
        </div>
      </Modal>
    </>
  )
}
