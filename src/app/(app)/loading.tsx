import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Same geometry as the rendered dashboard: 72px stat cards, the 7-day chart
 * panel, the low-stock table and the six recent-transaction rows. Static under
 * `prefers-reduced-motion` (Skeleton handles it), so no pulse, no shift.
 */
export default function DashboardLoading() {
  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Dashboard" />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton variant="stat" />
        <Skeleton variant="stat" />
        <Skeleton variant="stat" />
        <Skeleton variant="stat" />
      </div>

      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card title="Omzet 7 hari" padded={16}>
          <Skeleton variant="chart" />
        </Card>
        <Card title="Stok di bawah minimum" padded={0}>
          <Skeleton variant="row" count={5} />
        </Card>
      </div>

      <Card title="Transaksi terakhir" padded={0}>
        <Skeleton variant="row" count={6} />
      </Card>
    </div>
  );
}
