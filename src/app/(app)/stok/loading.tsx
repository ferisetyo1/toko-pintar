import { Skeleton } from "@/components/ui/skeleton";

export default function StokLoading() {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-14 flex-wrap items-center gap-3 py-3">
        <div className="min-w-0 flex-1">
          <Skeleton width={96} />
        </div>
        <Skeleton width={168} className="flex-row" />
      </div>
      <div className="grid grid-cols-1 gap-0 divide-y divide-border rounded-md border border-border bg-surface sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {["modal", "jual", "margin"].map((k) => (
          <div key={k} className="flex h-[72px] flex-col justify-center gap-2 px-4">
            <Skeleton width={104} />
            <Skeleton width={144} />
          </div>
        ))}
      </div>
      <Skeleton variant="row" count={4} />
      <Skeleton variant="row" count={6} />
    </div>
  );
}
