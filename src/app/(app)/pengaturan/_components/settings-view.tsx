'use client'

// Four tabs, one shop row. Every write is server-confirmed: the form keeps its
// values, errors come back per field, the footer button unlocks only when dirty.
import { useState, type FormEvent, type TextareaHTMLAttributes } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { logout } from '@/app/actions/auth'
import { saveSettings, updatePassword } from '@/app/actions/settings'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/components/ui/cn'
import { Field } from '@/components/ui/field'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { Tabs } from '@/components/ui/tabs'
import { Toast } from '@/components/ui/toast'
import type { Settings } from '@/lib/settings'
import { ROLE_LABEL, type Role } from '@/lib/roles'
import type { UserRow } from '@/lib/users'
import { UsersPanel } from './users-panel'
import { StrukPreview } from './struk-preview'
import { TABS, isTab, type TabId } from './tabs'

type Form = {
  namaToko: string
  alamat: string
  telepon: string
  kasirNama: string
  strukFooter: string
  strukLebar: '58' | '80'
  ppnAktif: boolean
  ppnPersen: string
  izinkanStokMinus: boolean
}

function toForm(s: Settings): Form {
  return {
    namaToko: s.namaToko,
    alamat: s.alamat,
    telepon: s.telepon,
    kasirNama: s.kasirNama,
    strukFooter: s.strukFooter,
    strukLebar: s.strukLebar,
    ppnAktif: s.ppnAktif,
    ppnPersen: String(s.ppnPersen),
    izinkanStokMinus: s.izinkanStokMinus,
  }
}

export type SettingsCounts = { produk: number; transaksi: number; member: number; kas: number }

export function SettingsView({
  settings,
  counts,
  role,
  userName,
  users,
}: {
  settings: Settings
  counts: SettingsCounts
  role: Role
  userName: string
  users: UserRow[]
}) {
  // Kasir and admin still own their password: the Akun tab stays open to everyone,
  // the rest of settings is owner-only (architecture §4).
  const allowed = TABS.filter((t) => role === 'pemilik' || t.value === 'akun')
  const router = useRouter()
  const params = useSearchParams()
  // The URL is the only tab state: a deep link (`?tab=akun`) is the same read.
  const requested = params.get('tab')
  const tab: TabId =
    isTab(requested) && allowed.some((t) => t.value === requested)
      ? (requested as TabId)
      : role === 'pemilik'
        ? 'toko'
        : 'akun'
  const [saved, setSaved] = useState(settings)
  const [form, setForm] = useState<Form>(() => toForm(settings))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [sandi, setSandi] = useState({ passwordLama: '', passwordBaru: '', passwordUlang: '' })
  const [sandiSaving, setSandiSaving] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const baseline = toForm(saved)
  const isDirty = (keys: (keyof Form)[]) => keys.some((k) => baseline[k] !== form[k])
  const dirtyToko = isDirty([
    'namaToko',
    'alamat',
    'telepon',
    'strukFooter',
    'strukLebar',
    'ppnAktif',
    'ppnPersen',
    'izinkanStokMinus',
  ])
  const dirtyAkun = isDirty(['kasirNama'])

  function set<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  function setSandiField(key: keyof typeof sandi, value: string) {
    setSandi((p) => ({ ...p, [key]: value }))
  }

  function go(next: TabId) {
    router.replace(next === 'toko' ? '/pengaturan' : `/pengaturan?tab=${next}`, { scroll: false })
  }

  function focusFirst(fieldErrors: Record<string, string>) {
    const first = Object.keys(fieldErrors)[0]
    if (!first) return
    document.getElementById(first)?.focus()
  }

  async function submit(e: FormEvent<HTMLFormElement>, allow: boolean) {
    e.preventDefault()
    // The save button stays focusable (aria-disabled) so the state is announced;
    // this guard is what actually blocks a no-op submit.
    if (saving || !allow) return
    setSaving(true)
    setErrors({})
    try {
      const result = await saveSettings({
        namaToko: form.namaToko,
        alamat: form.alamat,
        telepon: form.telepon,
        kasirNama: form.kasirNama,
        ppnAktif: form.ppnAktif,
        ppnPersen: form.ppnAktif ? form.ppnPersen : 0,
        strukFooter: form.strukFooter,
        strukLebar: form.strukLebar,
        izinkanStokMinus: form.izinkanStokMinus,
      })
      if (!result.ok) {
        const fieldErrors = result.fieldErrors ?? {}
        setErrors({ ...fieldErrors, form: result.error })
        focusFirst(fieldErrors)
        return
      }
      setSaved(result.data)
      setForm(toForm(result.data))
      setToast('Pengaturan disimpan')
      router.refresh()
    } finally {
      setSaving(false)
    }
  }

  async function submitPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (sandiSaving) return
    setSandiSaving(true)
    setErrors({})
    try {
      const result = await updatePassword(sandi)
      if (!result.ok) {
        const fieldErrors = result.fieldErrors ?? {}
        setErrors({ ...fieldErrors, form: result.error })
        focusFirst(fieldErrors)
        return
      }
      setSandi({ passwordLama: '', passwordBaru: '', passwordUlang: '' })
      setToast('Kata sandi diubah')
      router.refresh()
    } finally {
      setSandiSaving(false)
    }
  }

  async function signOut() {
    setLoggingOut(true)
    await logout()
  }

  return (
    <div className="flex flex-col gap-3">
      <Tabs
        items={allowed.map((t) => ({ value: t.value, label: t.label }))}
        value={tab}
        onChange={(value) => go(value as TabId)}
        variant="chip"
        scroll
        label="Bagian pengaturan"
        panels
      />

      <fieldset
        id={`panel-${tab}`}
        className="min-w-0"
        role="tabpanel"
        aria-label={TABS.find((t) => t.value === tab)?.label}
      >
        <legend className="sr-only">{TABS.find((t) => t.value === tab)?.label}</legend>
        {tab === 'toko' ? (
          <form onSubmit={(e) => submit(e, dirtyToko)} className="flex flex-col gap-3" noValidate>
            <Card title="Profil toko" dense>
              <div className="flex flex-col gap-3">
                <Field label="Nama toko" htmlFor="namaToko" required error={errors.namaToko}>
                  <Input
                    id="namaToko"
                    value={form.namaToko}
                    maxLength={80}
                    autoComplete="organization"
                    disabled={saving}
                    invalid={Boolean(errors.namaToko)}
                    onChange={(e) => set('namaToko', e.target.value)}
                  />
                </Field>
                <Field label="Alamat" htmlFor="alamat" error={errors.alamat} hint="Tampil di struk.">
                  <Input
                    id="alamat"
                    value={form.alamat}
                    maxLength={200}
                    autoComplete="street-address"
                    disabled={saving}
                    invalid={Boolean(errors.alamat)}
                    onChange={(e) => set('alamat', e.target.value)}
                  />
                </Field>
                <Field label="Telepon" htmlFor="telepon" error={errors.telepon} hint="Tampil di struk.">
                  <Input
                    id="telepon"
                    type="tel"
                    value={form.telepon}
                    maxLength={30}
                    autoComplete="tel"
                    disabled={saving}
                    invalid={Boolean(errors.telepon)}
                    onChange={(e) => set('telepon', e.target.value)}
                  />
                </Field>
              </div>
            </Card>

            <Card title="Struk & pajak" dense>
              <div className="flex flex-col gap-3">
                <SwitchRow
                  id="ppnAktif"
                  label="Pajak (PPN)"
                  hint="Tambahkan PPN di atas subtotal setelah diskon."
                  checked={form.ppnAktif}
                  disabled={saving}
                  onChange={(next) => set('ppnAktif', next)}
                />

                {form.ppnAktif ? (
                  <Field
                    label="Persen PPN"
                    htmlFor="ppnPersen"
                    required
                    error={errors.ppnPersen}
                    hint="Angka bulat 1–100."
                  >
                    <Input
                      id="ppnPersen"
                      value={form.ppnPersen}
                      numeric
                      maxLength={3}
                      suffix="%"
                      disabled={saving}
                      invalid={Boolean(errors.ppnPersen)}
                      onChange={(e) => set('ppnPersen', e.target.value.replace(/\D/g, '').slice(0, 3))}
                      className="w-24"
                    />
                  </Field>
                ) : null}

                <div className="flex flex-col gap-1.5">
                  <p id="lebar-struk-label" className="text-base font-medium text-ink">
                    Lebar struk
                  </p>
                  <Segmented
                    labelId="lebar-struk-label"
                    value={form.strukLebar}
                    disabled={saving}
                    onChange={(value) => set('strukLebar', value)}
                    options={[
                      { value: '58', label: '58 mm' },
                      { value: '80', label: '80 mm' },
                    ]}
                  />
                  <p className="text-xs text-ink-muted">Dipakai printer Bluetooth dan cetak browser.</p>
                </div>

                <Field
                  label="Footer struk"
                  htmlFor="strukFooter"
                  error={errors.strukFooter}
                  hint="Dicetak di bawah total. Boleh dua baris."
                >
                  <Textarea
                    id="strukFooter"
                    value={form.strukFooter}
                    maxLength={240}
                    rows={2}
                    disabled={saving}
                    invalid={Boolean(errors.strukFooter)}
                    onChange={(value) => set('strukFooter', value)}
                  />
                </Field>
              </div>
            </Card>

            <Card title="Stok" dense>
              <div className="flex flex-col gap-2">
                <SwitchRow
                  id="izinkanStokMinus"
                  label="Izinkan penjualan saat stok habis"
                  hint="Berlaku pada transaksi berikutnya."
                  checked={form.izinkanStokMinus}
                  disabled={saving}
                  onChange={(next) => set('izinkanStokMinus', next)}
                />
                <p
                  className={cn(
                    'flex items-start gap-1.5 rounded-sm px-2 py-1.5 text-xs',
                    form.izinkanStokMinus
                      ? 'bg-warning-soft text-warning-ink'
                      : 'bg-surface-2 text-ink-muted',
                  )}
                >
                  <Icon name="alert-triangle" size={14} className="mt-0.5 shrink-0" />
                  <span>Stok boleh minus: penjualan tetap tercatat walau stok habis</span>
                </p>
              </div>
            </Card>

            <FormError message={errors.form} />
            <SaveBar dirty={dirtyToko} saving={saving} />
          </form>
        ) : null}

        {tab === 'akun' ? (
          <div className="flex flex-col gap-3">
            {role === 'pemilik' ? (
            <form onSubmit={(e) => submit(e, dirtyAkun)} className="flex flex-col gap-3" noValidate>
              <Card title="Operator" dense>
                <Field
                  label="Nama kasir"
                  htmlFor="kasirNama"
                  required
                  error={errors.kasirNama}
                  hint="Tertulis sebagai kasir pada transaksi dan struk berikutnya."
                >
                  <Input
                    id="kasirNama"
                    value={form.kasirNama}
                    maxLength={40}
                    autoComplete="name"
                    disabled={saving}
                    invalid={Boolean(errors.kasirNama)}
                    onChange={(e) => set('kasirNama', e.target.value)}
                  />
                </Field>
              </Card>
              <FormError message={errors.form} />
              <SaveBar dirty={dirtyAkun} saving={saving} />
            </form>
            ) : (
              <Card title="Akun" dense>
                <p className="text-sm text-ink-muted">
                  Masuk sebagai <span className="font-medium text-ink">{userName}</span> (
                  {ROLE_LABEL[role]}). Ganti kata sandi kapan saja; nama, email, dan peran diatur pemilik.
                </p>
              </Card>
            )}

            <Card title="Ubah kata sandi" dense>
              <form onSubmit={submitPassword} className="flex flex-col gap-3" noValidate>
                <Field label="Kata sandi saat ini" htmlFor="passwordLama" required error={errors.passwordLama}>
                  <Input
                    id="passwordLama"
                    type="password"
                    size={40}
                    autoComplete="current-password"
                    maxLength={72}
                    disabled={sandiSaving}
                    invalid={Boolean(errors.passwordLama)}
                    value={sandi.passwordLama}
                    onChange={(e) => setSandiField('passwordLama', e.target.value)}
                  />
                </Field>
                <Field
                  label="Kata sandi baru"
                  htmlFor="passwordBaru"
                  required
                  error={errors.passwordBaru}
                  hint="6–72 karakter."
                >
                  <Input
                    id="passwordBaru"
                    type="password"
                    size={40}
                    autoComplete="new-password"
                    maxLength={72}
                    disabled={sandiSaving}
                    invalid={Boolean(errors.passwordBaru)}
                    value={sandi.passwordBaru}
                    onChange={(e) => setSandiField('passwordBaru', e.target.value)}
                  />
                </Field>
                <Field label="Ulangi kata sandi baru" htmlFor="passwordUlang" required error={errors.passwordUlang}>
                  <Input
                    id="passwordUlang"
                    type="password"
                    size={40}
                    autoComplete="new-password"
                    maxLength={72}
                    disabled={sandiSaving}
                    invalid={Boolean(errors.passwordUlang)}
                    value={sandi.passwordUlang}
                    onChange={(e) => setSandiField('passwordUlang', e.target.value)}
                  />
                </Field>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-ink-muted">Tidak ada pemulihan kata sandi. Simpan di tempat aman.</p>
                  <Button type="submit" variant="primary" loading={sandiSaving}>
                    Ubah kata sandi
                  </Button>
                </div>
              </form>
            </Card>

            <Card title="Keluar" dense>
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-ink-muted">Akhiri sesi di perangkat ini.</p>
                <Button variant="dangerGhost" loading={loggingOut} onClick={signOut}>
                  Keluar
                </Button>
              </div>
            </Card>
          </div>
        ) : null}

        {tab === 'pengguna' && role === 'pemilik' ? <UsersPanel users={users} /> : null}

        {tab === 'struk' ? (
          <div className="flex flex-col gap-3">
            <Card
              title="Pratinjau struk"
              dense
              action={
                <Button size="sm" onClick={() => go('toko')}>
                  Ubah footer
                </Button>
              }
            >
              <div className="flex flex-col items-center gap-2 bg-surface-2 p-3">
                <StrukPreview
                  namaToko={form.namaToko}
                  alamat={form.alamat}
                  telepon={form.telepon}
                  kasir={form.kasirNama}
                  footer={form.strukFooter}
                  lebar={form.strukLebar}
                  ppnAktif={form.ppnAktif}
                  ppnPersen={Number(form.ppnPersen) || 0}
                />
                <p className="text-2xs text-ink-muted">
                  Contoh transaksi · lebar {form.strukLebar} mm
                </p>
              </div>
            </Card>
            <p className="text-xs text-ink-muted">
              Footer dan lebar struk diatur di tab Toko. Nomor struk dan isi baris berasal dari transaksi
              asli saat dicetak.
            </p>
          </div>
        ) : null}

        {tab === 'data' ? (
          <Card title="Isi database" dense>
            <dl className="grid grid-cols-2 gap-2">
              {(
                [
                  ['Produk aktif', counts.produk],
                  ['Transaksi', counts.transaksi],
                  ['Member', counts.member],
                  ['Mutasi kas', counts.kas],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="rounded-sm bg-surface-2 px-2 py-1.5">
                  <dt className="text-2xs tracking-[0.04em] text-ink-muted uppercase">{label}</dt>
                  <dd className="text-md font-semibold tabular-nums">
                    {new Intl.NumberFormat('id-ID').format(value)}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-ink-muted">
              Hanya baca. Data contoh diisi dari CLI dengan <code className="font-mono">npm run db:seed</code>;
              tidak ada aksi hapus di halaman ini.
            </p>
          </Card>
        ) : null}
      </fieldset>

      {toast ? (
        <div className="fixed right-4 bottom-4 z-50">
          <Toast tone="success" title={toast} onClose={() => setToast(null)} />
        </div>
      ) : null}
    </div>
  )
}

function SaveBar({ dirty, saving }: { dirty: boolean; saving: boolean }) {
  return (
    <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 border-t border-border bg-bg/95 py-2 backdrop-blur-sm">
      <p className="text-2xs text-ink-muted" aria-live="polite">
        {dirty ? 'Ada perubahan belum disimpan' : 'Belum ada perubahan'}
      </p>
      <Button type="submit" variant="primary" aria-disabled={!dirty || saving} loading={saving}>
        Simpan perubahan
      </Button>
    </div>
  )
}

function FormError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p role="alert" className="text-xs text-danger-ink">
      {message}
    </p>
  )
}

function SwitchRow({
  id,
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  id: string
  label: string
  hint?: string
  checked: boolean
  disabled?: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <label htmlFor={id} className="text-base font-medium text-ink">
          {label}
        </label>
        {hint ? <p className="text-xs text-ink-muted">{hint}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="text-xs text-ink-muted">{checked ? 'Aktif' : 'Mati'}</span>
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={checked}
          disabled={disabled}
          onClick={() => onChange(!checked)}
          className={cn(
            'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-[120ms] ease-out disabled:cursor-not-allowed disabled:opacity-45',
            checked ? 'border-primary bg-primary' : 'border-border-strong bg-surface-3',
          )}
        >
          <span
            className={cn(
              'inline-block size-4 rounded-full bg-surface transition-transform duration-[120ms] ease-out',
              checked ? 'translate-x-[18px]' : 'translate-x-0.5',
            )}
            aria-hidden="true"
          />
        </button>
      </div>
    </div>
  )
}

function Segmented<T extends string>({
  labelId,
  value,
  options,
  disabled,
  onChange,
}: {
  labelId: string
  value: T
  options: readonly { value: T; label: string }[]
  disabled?: boolean
  onChange: (value: T) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelId}
      className="inline-flex w-fit rounded-sm border border-border bg-surface-2 p-0.5"
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'h-7 rounded-sm px-3 text-xs font-medium transition-colors duration-[120ms] ease-out disabled:cursor-not-allowed disabled:opacity-45',
              selected
                ? 'border border-border bg-surface text-ink'
                : 'border border-transparent text-ink-muted hover:text-ink',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

function Textarea({
  value,
  rows,
  maxLength,
  disabled,
  invalid,
  onChange,
  ...rest
}: {
  value: string
  rows: number
  maxLength: number
  disabled?: boolean
  invalid?: boolean
  onChange: (value: string) => void
} & Pick<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  'id' | 'aria-describedby' | 'aria-invalid' | 'aria-required'
>) {
  return (
    <textarea
      {...rest}
      value={value}
      rows={rows}
      maxLength={maxLength}
      disabled={disabled}
      aria-invalid={invalid || rest['aria-invalid'] || undefined}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'w-full resize-y rounded-sm border bg-surface px-2 py-1.5 text-sm text-ink transition-colors duration-[120ms] ease-out',
        'placeholder:text-ink-subtle hover:border-border-strong focus:border-primary focus-visible:outline-2',
        'disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-ink-subtle',
        invalid ? 'border-danger' : 'border-border',
      )}
    />
  )
}
