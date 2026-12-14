import { Skeleton } from '@/components/ui/skeleton'

export default function KasbonDetailLoading() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 py-3">
        <div className="flex flex-col gap-1">
          <Skeleton width={140} className="h-5" />
          <Skeleton width={280} className="h-3" />
        </div>
        <Skeleton width={200} className="h-8" />
      </div>

      <div className="rounded-md border border-border bg-surface p-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Skeleton width={120} className="h-8" />
          <Skeleton width={120} className="h-8" />
          <Skeleton width={120} className="h-8" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="overflow-hidden rounded-md border border-border bg-surface">
          <div className="flex h-10 items-center border-b border-border-subtle px-3">
            <Skeleton width={140} className="h-3" />
          </div>
          <Skeleton variant="row" count={4} />
        </div>
        <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4">
          <Skeleton width={120} className="h-3" />
          <Skeleton width={160} className="h-8" />
          <Skeleton width={100} className="h-3" />
          <Skeleton width="100%" className="h-10" />
          <Skeleton width="100%" className="h-10" />
          <Skeleton width="100%" className="h-10" />
        </div>
      </div>
    </div>
  )
}
