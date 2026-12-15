import { requireAccess } from '@/lib/auth'
import type { Metadata } from 'next'
import { PageHeader } from '@/components/ui/page-header'
import { businessDate } from '@/lib/date'
import { listPromos } from '@/lib/promos'
import { PromoManager } from './_components/promo-manager'

export const metadata: Metadata = { title: 'Promo' }

export default async function PromoPage() {
  await requireAccess('promo')
  const promos = await listPromos()
  const today = businessDate()
  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Promo" subtitle={`${promos.length} promo`} />
      <PromoManager promos={promos} today={today} />
    </div>
  )
}
