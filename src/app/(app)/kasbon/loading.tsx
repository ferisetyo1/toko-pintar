import { Skeleton } from '@/components/ui/skeleton'

export default function KasbonLoading() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 py-3">
        <div className="flex flex-col gap-1">
          <Skeleton width={96} className="h-5" />
          <Skeleton width={220} className="h-3" />
        </div>
        <Skeleton width={140} className="h-8" />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Skeleton variant="stat" />
        <Skeleton variant="stat" />
        <Skeleton variant="stat" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton width={180} className="h-8" />
        <Skeleton width={280} className="h-8" />
      </div>

      <div className="overflow-hidden rounded-md border border-border bg-surface">
        <div className="flex h-[30px] items-center gap-3 bg-surface-2 px-3">
          <Skeleton width={120} className="h-3" />
          <Skeleton width={80} className="h-3" />
          <Skeleton width={80} className="h-3" />
          <Skeleton width={80} className="h-3" />
        </div>
        <Skeleton variant="row" count={8} />
        <div className="flex h-10 items-center justify-between px-3">
          <Skeleton width={120} className="h-3" />
          <Skeleton width={88} className="h-6" />
        </div>
      </div>
    </div>
  )
}
