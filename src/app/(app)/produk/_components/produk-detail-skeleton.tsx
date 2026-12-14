import { Skeleton } from "@/components/ui/skeleton";

/** 440px column + ledger column, matching `/produk/[id]`. */
export function ProdukDetailSkeleton() {
  return (
    <div aria-busy="true">
      <div className="flex min-h-14 items-center py-3">
        <Skeleton width={180} />
      </div>
      <Skeleton width={320} className="mb-3" />
      <div className="grid gap-4 [@media(min-width:1100px)]:grid-cols-[440px_minmax(0,1fr)]">
        <div className="rounded-md border border-border bg-surface">
          <div className="h-10 border-b border-border-subtle" />
          <div className="flex flex-col gap-3 p-3">
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i} className="flex flex-col gap-1.5">
                <Skeleton width={64} />
                <div className="h-8 w-full rounded-sm bg-surface-3" />
              </div>
            ))}
          </div>
        </div>
        <div className="overflow-hidden rounded-md border border-border bg-surface">
          <div className="h-10 border-b border-border-subtle" />
          <div className="h-[var(--thead-h)] border-b border-border-subtle bg-surface-2" />
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-[var(--row-h)] border-b border-border-subtle bg-surface-3/50 last:border-b-0" />
          ))}
        </div>
      </div>
    </div>
  );
}
