'use client'

// Owner-only user management. The table is the whole surface: one dialog adds
// or edits a person, one resets a password, one archives.
import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { addUser, archiveUser, resetPassword, updateUser } from '@/app/actions/users'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { Select } from '@/components/ui/select'
import { Toast } from '@/components/ui/toast'
import { formatDateTime } from '@/lib/date'
import { ROLE_LABEL, ROLES, type Role } from '@/lib/roles'
import type { UserRow } from '@/lib/users'

type Editor = null | { mode: 'add' | 'edit'; user?: UserRow } | { mode: 'sandi'; user: UserRow }

const ROLE_OPTIONS = ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))

function initials(nama: string): string {
  const parts = nama.trim().split(/\s+/).slice(0, 2)
  return parts.map((p) => p.charAt(0).toUpperCase()).join('') || '?'
}

export function UsersPanel({ users }: { users: UserRow[] }) {
  const router = useRouter()
  const [editor, setEditor] = useState<Editor>(null)
  const [form, setForm] = useState({
    nama: '',
    email: '',
    role: 'kasir' as Role,
    password: '',
    passwordUlang: '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [archive, setArchive] = useState<UserRow | null>(null)

  function open(mode: 'add' | 'edit' | 'sandi', user?: UserRow) {
    setErrors({})
    setForm({
      nama: user?.nama ?? '',
      email: user?.email ?? '',
      role: user?.role ?? 'kasir',
      password: '',
      passwordUlang: '',
    })
    setEditor(mode === 'sandi' ? { mode, user: user! } : { mode, user })
  }

  function close() {
    if (saving) return
    setEditor(null)
    setErrors({})
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!editor || saving) return
    if (editor.mode !== 'edit' && form.password !== form.passwordUlang) {
      setErrors({ passwordUlang: 'Kata sandi tidak sama.' })
      return
    }
    setSaving(true)
    setErrors({})
    try {
      const result =
        editor.mode === 'add'
          ? await addUser({
              nama: form.nama,
              email: form.email,
              role: form.role,
              password: form.password,
            })
          : editor.mode === 'edit'
            ? await updateUser({
                id: editor.user!.id,
                nama: form.nama,
                email: form.email,
                role: form.role,
              })
            : await resetPassword({ id: editor.user!.id, password: form.password })
      if (!result.ok) {
        setErrors({ ...(result.fieldErrors ?? {}), form: result.error })
        return
      }
      setToast(
        editor.mode === 'add'
          ? 'Pengguna ditambahkan'
          : editor.mode === 'edit'
            ? 'Pengguna diperbarui'
            : 'Kata sandi direset',
      )
      setEditor(null)
      router.refresh()
    } finally {
      setSaving(false)
    }
  }

  async function confirmArchive() {
    if (!archive) return { ok: false, message: 'Tidak ada pengguna.' }
    const result = await archiveUser({ id: archive.id, arsip: !archive.arsip })
    if (!result.ok) return { ok: false, message: result.error }
    setToast(archive.arsip ? 'Pengguna dipulihkan' : 'Pengguna diarsipkan')
    router.refresh()
    return { ok: true }
  }

  const columns: DataTableColumn<UserRow>[] = [
    {
      key: 'nama',
      header: 'Nama',
      render: (u) => (
        <span className="flex items-center gap-2.5">
          <span
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary-ink"
            aria-hidden="true"
          >
            {initials(u.nama)}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-base font-medium text-ink">{u.nama}</span>
            <span className="block truncate text-xs text-ink-subtle">{u.email}</span>
            <span className="block truncate text-xs text-ink-subtle">
              {u.lastLoginAt ? `Terakhir masuk ${formatDateTime(u.lastLoginAt)}` : 'Belum pernah masuk'}
            </span>
          </span>
        </span>
      ),
    },
    {
      key: 'role',
      header: 'Peran',
      render: (u) => (
        <Badge tone={u.role === 'pemilik' ? 'primary' : u.role === 'admin' ? 'info' : 'neutral'} size={20}>
          {ROLE_LABEL[u.role]}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (u) => (
        <Badge tone={u.arsip ? 'neutral' : 'success'} size={20}>
          {u.arsip ? 'Diarsipkan' : 'Aktif'}
        </Badge>
      ),
    },
  ]

  const title =
    editor?.mode === 'add'
      ? 'Tambah pengguna'
      : editor?.mode === 'edit'
        ? 'Ubah pengguna'
        : 'Reset kata sandi'

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-[220px] flex-1 text-sm text-ink-muted">
          Tiga peran tetap: pemilik, admin, kasir. Minimal satu pemilik aktif harus ada.
        </p>
        <Button variant="primary" size="md" onClick={() => open('add')}>
          Tambah pengguna
        </Button>
      </div>

      <div className="rounded-md border border-border bg-surface">
        <DataTable
          columns={columns}
          rows={users}
          rowKey={(u) => u.id}
          caption="Daftar pengguna toko"
          stickyHeader={false}
          rowHeight={56}
          empty={<p className="px-3 py-6 text-center text-sm text-ink-muted">Belum ada pengguna.</p>}
          rowActions={(u) => (
            <span className="flex items-center justify-end gap-1">
              <Button size="sm" variant="ghost" onClick={() => open('edit', u)}>
                Ubah
              </Button>
              <Button size="sm" variant="ghost" onClick={() => open('sandi', u)}>
                Sandi
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setArchive(u)}
                aria-label={`${u.arsip ? 'Pulihkan' : 'Arsipkan'} ${u.nama}`}
              >
                {u.arsip ? 'Pulihkan' : 'Arsipkan'}
              </Button>
            </span>
          )}
        />
      </div>

      <Modal
        open={editor !== null}
        onClose={close}
        title={title}
        size={400}
        submitting={saving}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" form="user-form" variant="primary" loading={saving}>
              Simpan
            </Button>
          </div>
        }
      >
        <form id="user-form" onSubmit={submit} className="flex flex-col gap-3" noValidate>
          {editor?.mode !== 'sandi' ? (
            <>
              <Field label="Nama" htmlFor="user-nama" required error={errors.nama}>
                <Input
                  id="user-nama"
                  value={form.nama}
                  maxLength={40}
                  autoComplete="off"
                  disabled={saving}
                  invalid={Boolean(errors.nama)}
                  onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))}
                />
              </Field>
              <Field label="Email" htmlFor="user-email" required error={errors.email}>
                <Input
                  id="user-email"
                  type="email"
                  inputMode="email"
                  value={form.email}
                  maxLength={120}
                  autoComplete="off"
                  disabled={saving}
                  invalid={Boolean(errors.email)}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                />
              </Field>
              <Field label="Peran" htmlFor="user-role" required error={errors.role}>
                <Select
                  id="user-role"
                  size={40}
                  options={ROLE_OPTIONS}
                  value={form.role}
                  disabled={saving}
                  invalid={Boolean(errors.role)}
                  onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as Role }))}
                />
              </Field>
            </>
          ) : (
            <p className="text-sm text-ink-muted">
              Kata sandi baru untuk <span className="font-medium text-ink">{editor.user?.nama}</span>.
            </p>
          )}

          {editor?.mode !== 'edit' ? (
            <>
              <Field
                label={editor?.mode === 'sandi' ? 'Kata sandi baru' : 'Kata sandi'}
                htmlFor="user-password"
                required
                error={errors.password}
                hint="6–72 karakter."
              >
                <Input
                  id="user-password"
                  type="password"
                  value={form.password}
                  maxLength={72}
                  autoComplete="new-password"
                  disabled={saving}
                  invalid={Boolean(errors.password)}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                />
              </Field>
              <Field label="Ulangi kata sandi" htmlFor="user-password-ulang" required error={errors.passwordUlang}>
                <Input
                  id="user-password-ulang"
                  type="password"
                  value={form.passwordUlang}
                  maxLength={72}
                  autoComplete="new-password"
                  disabled={saving}
                  invalid={Boolean(errors.passwordUlang)}
                  onChange={(e) => setForm((f) => ({ ...f, passwordUlang: e.target.value }))}
                />
              </Field>
            </>
          ) : null}

          {errors.form ? (
            <p role="alert" className="text-sm text-danger-ink">
              {errors.form}
            </p>
          ) : null}
        </form>
      </Modal>

      <ConfirmDialog
        open={archive !== null}
        onOpenChange={(open) => {
          if (!open) setArchive(null)
        }}
        title={archive?.arsip ? 'Pulihkan pengguna' : 'Arsipkan pengguna'}
        body={
          <p className="text-sm text-ink-muted">
            {archive?.arsip
              ? `${archive.nama} bisa masuk lagi dengan kata sandinya.`
              : `${archive?.nama} tidak bisa masuk lagi. Nama pada transaksi lama tidak berubah.`}
          </p>
        }
        confirmLabel={archive?.arsip ? 'Pulihkan' : 'Arsipkan'}
        tone={archive?.arsip ? 'primary' : 'danger'}
        onConfirm={confirmArchive}
      />

      {toast ? (
        <div className="fixed right-4 bottom-4 z-50">
          <Toast tone="success" title={toast} onClose={() => setToast(null)} />
        </div>
      ) : null}
    </div>
  )
}
