import { Skeleton } from "@/components/ui/skeleton";

export default function OpnameLoading() {
  return (
    <div className="mx-auto flex w-full max-w-[880px] flex-col gap-3">
      <div className="flex min-h-14 items-center gap-3 py-3">
        <div className="min-w-0 flex-1">
          <Skeleton width={120} />
        </div>
        <Skeleton width={64} />
      </div>
      <div className="flex items-center gap-2">
        <Skeleton width={230} className="flex-row" />
        <Skeleton width={256} className="ml-auto flex-row" />
      </div>
      <div className="flex flex-col gap-1 rounded-md border border-border bg-surface p-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-11 animate-pulse rounded-sm bg-surface-3" aria-hidden="true" />
        ))}
      </div>
      <div className="h-[76px] animate-pulse rounded-sm bg-surface-3" aria-hidden="true" />
      <div className="h-14 animate-pulse rounded-sm bg-surface-3" aria-hidden="true" />
    </div>
  );
}
