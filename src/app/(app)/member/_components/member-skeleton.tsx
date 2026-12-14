import { Skeleton } from "@/components/ui/skeleton";

/** Same geometry as the loaded page: header, toolbar, 8 rows, pagination. */
export function MemberSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <div className="flex min-h-14 items-center py-3">
        <Skeleton width={140} />
      </div>
      <div className="flex min-h-10 items-center gap-2">
        <div className="h-8 w-60 rounded-sm bg-surface-3" />
        <div className="h-8 w-16 rounded-sm bg-surface-3" />
      </div>
      <div className="overflow-hidden rounded-md border border-border bg-surface">
        <div className="h-[var(--thead-h)] border-b border-border-subtle bg-surface-2" />
        {Array.from({ length: 8 }, (_, i) => (
          <div
            key={i}
            className="h-[var(--row-h)] border-b border-border-subtle bg-surface-3/50 last:border-b-0"
          />
        ))}
      </div>
      <div className="flex min-h-10 items-center justify-between py-2">
        <Skeleton width={96} />
        <Skeleton width={72} />
      </div>
    </div>
  );
}
