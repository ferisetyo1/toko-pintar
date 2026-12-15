import { requireSession } from '@/lib/auth'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { PageHeader } from '@/components/ui/page-header'
import { sql } from '@/lib/db'
import { getSettings } from '@/lib/settings'
import { listUsers } from '@/lib/users'
import { SettingsView, type SettingsCounts } from './_components/settings-view'

export const metadata: Metadata = { title: 'Pengaturan' }

/** Four counts, one round trip, read-only (the Data tab has no write). */
async function dataCounts(): Promise<SettingsCounts> {
  const rows = (await sql.query(
    `select (select count(*)::int from products where not arsip) as produk,
            (select count(*)::int from sales) as transaksi,
            (select count(*)::int from pelanggan where not arsip) as member,
            (select count(*)::int from kas_entries) as kas`,
    [],
  )) as unknown as SettingsCounts[]
  return rows[0] ?? { produk: 0, transaksi: 0, member: 0, kas: 0 }
}

export default async function PengaturanPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>
}) {
  const user = await requireSession()
  const sp = await searchParams
  const requested = typeof sp.tab === 'string' ? sp.tab : null
  // Everyone keeps the Akun tab (own password); every other tab is owner-only.
  if (user.role !== 'pemilik' && requested !== 'akun') redirect('/')

  const settings = await getSettings()
  if (!settings) redirect('/setup')

  const pemilik = user.role === 'pemilik'
  const counts = pemilik ? await dataCounts() : { produk: 0, transaksi: 0, member: 0, kas: 0 }
  const users = pemilik ? await listUsers() : []

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-3">
      <PageHeader title="Pengaturan" />
      <SettingsView
        settings={settings}
        counts={counts}
        role={user.role}
        userName={user.nama}
        users={users}
      />
    </div>
  )
}
