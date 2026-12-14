import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page-header'
import { Skeleton } from '@/components/ui/skeleton'

/** Same geometry as the loaded list: header, 40px toolbar, 30px thead, 8 rows. */
export default function TransaksiLoading() {
  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Transaksi" />
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-7 w-[272px]" />
        <Skeleton className="h-8 w-[120px]" />
        <Skeleton className="h-8 w-60" />
      </div>
      <Card padded={0} className="overflow-hidden">
        <Skeleton variant="row" count={8} />
      </Card>
    </div>
  )
}
