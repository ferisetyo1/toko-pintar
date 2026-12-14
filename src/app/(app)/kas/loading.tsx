import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page-header'
import { Skeleton } from '@/components/ui/skeleton'

/** Same geometry as the loaded page: header, toolbar chips, ledger, aside. */
export default function KasLoading() {
  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Kas" />
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-7 w-[220px]" />
            <Skeleton className="h-8 w-[120px]" />
            <Skeleton className="h-8 w-[140px]" />
            <Skeleton className="h-8 w-[180px]" />
          </div>
          <Card padded={0}>
            <Skeleton variant="row" count={10} />
          </Card>
        </div>
        <div className="flex flex-col gap-3">
          <Skeleton variant="stat" />
          <Skeleton variant="card" />
        </div>
      </div>
    </div>
  )
}
