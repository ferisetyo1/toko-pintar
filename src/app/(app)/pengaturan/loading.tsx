import { Skeleton } from '@/components/ui/skeleton'

/** Same geometry as the form: 56 header, 36 tabs, two panels of fields. */
export default function Loading() {
  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-3">
      <div className="flex h-14 items-center">
        <Skeleton width={140} />
      </div>
      <div className="flex gap-1.5">
        <Skeleton width={64} />
        <Skeleton width={64} />
        <Skeleton width={64} />
        <Skeleton width={64} />
      </div>
      <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4">
        <Skeleton width="30%" />
        <Skeleton variant="row" count={3} />
      </div>
      <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4">
        <Skeleton width="40%" />
        <Skeleton variant="row" count={2} />
      </div>
    </div>
  )
}
