import { Skeleton } from '@/components/ui/skeleton'

/** Tile placeholders only: the search field is never blocked (ticket 03 AC 12). */
export default function KasirLoading() {
  return (
    <div className="flex min-h-0 flex-col">
      <div className="grid gap-1.5 px-3 pt-3 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]">
        {Array.from({ length: 12 }, (_, i) => (
          <Skeleton key={i} variant="tile" />
        ))}
      </div>
    </div>
  )
}
