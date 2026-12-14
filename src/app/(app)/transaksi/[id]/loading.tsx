import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

/** Same geometry as the loaded detail: header, item table, kas card, summary. */
export default function TransaksiDetailLoading() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-h-14 flex-wrap items-center gap-3 py-3">
        <Skeleton className="size-4" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Skeleton className="h-5 w-52" />
          <Skeleton className="h-3 w-64" />
        </div>
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-8 w-32" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-3">
          <Card padded={0} className="overflow-hidden">
            <Skeleton variant="row" count={5} />
          </Card>
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
        <Card>
          <Skeleton variant="text" count={7} />
        </Card>
      </div>
    </div>
  )
}
