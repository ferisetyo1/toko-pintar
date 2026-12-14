'use client'

// The two tabs are navigations, not local state: the Pelanggan tab reads a
// different query shape and the URL must survive a reload.
import { useRouter } from 'next/navigation'
import { Tabs } from '@/components/ui/tabs'

export function KasbonTabs({
  value,
  status,
  q,
  pelanggan,
}: {
  value: 'kasbon' | 'pelanggan'
  status: string
  q: string
  pelanggan: string
}) {
  const router = useRouter()

  function href(tab: 'kasbon' | 'pelanggan'): string {
    const params = new URLSearchParams()
    if (tab === 'pelanggan') params.set('tab', 'pelanggan')
    if (status && status !== 'aktif') params.set('status', status)
    if (q) params.set('q', q)
    if (pelanggan) params.set('pelanggan', pelanggan)
    const s = params.toString()
    return s ? `/kasbon?${s}` : '/kasbon'
  }

  return (
    <Tabs
      label="Kasbon dan pelanggan"
      value={value}
      items={[
        { value: 'kasbon', label: 'Kasbon' },
        { value: 'pelanggan', label: 'Pelanggan' },
      ]}
      onChange={(next) => router.push(href(next === 'pelanggan' ? 'pelanggan' : 'kasbon'))}
    />
  )
}
