import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { PageHeader } from '@/components/ui/page-header'
import { sql } from '@/lib/db'
import { getSettings } from '@/lib/settings'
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

export default async function PengaturanPage() {
  const settings = await getSettings()
  if (!settings) redirect('/setup')

  const counts = await dataCounts()

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-3">
      <PageHeader title="Pengaturan" />
      <SettingsView settings={settings} counts={counts} />
    </div>
  )
}
