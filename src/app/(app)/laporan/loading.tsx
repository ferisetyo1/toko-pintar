import { Skeleton } from "@/components/ui/skeleton";

/** Same geometry as the page: header, range bar, KPI strip, per-day table, two panel rows. */
export default function LaporanLoading() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-h-14 items-center">
        <Skeleton width={112} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} width={72} />
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Skeleton width={136} />
          <Skeleton width={136} />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-px overflow-hidden rounded-md border border-border bg-border xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="bg-surface px-3 py-3">
            <Skeleton variant="stat" />
          </div>
        ))}
      </div>

      <div className="rounded-md border border-border bg-surface">
        <div className="border-b border-border-subtle px-3 py-3">
          <Skeleton width={64} />
        </div>
        <Skeleton variant="row" count={7} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton variant="card" />
        <Skeleton variant="card" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton variant="card" />
        <Skeleton variant="card" />
      </div>
    </div>
  );
}
