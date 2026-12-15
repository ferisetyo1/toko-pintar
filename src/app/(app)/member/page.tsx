import { requireAccess } from '@/lib/auth'
import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { formatDateTime } from "@/lib/date";
import { listMembers, type MemberRow } from "@/lib/pelanggan";
import { PAGE_SIZE, readSearch } from "./_components/filters";
import { MemberPagination } from "./_components/member-pagination";
import { MemberTable, type MemberTableItem } from "./_components/member-table";
import { MemberToolbar } from "./_components/member-toolbar";
import { RetryButton } from "./_components/retry-button";

export const metadata: Metadata = { title: "Member" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** `14 Des` from the last-purchase timestamp; em dash when there is none. */
function terakhirLabel(iso: string | null): string {
  if (!iso) return "—";
  const [tanggal, bulan] = formatDateTime(iso).split(" ");
  return bulan ? `${tanggal} ${bulan}` : "—";
}

export default async function MemberPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAccess('member')
  const filters = readSearch(await searchParams);

  let result: { rows: MemberRow[]; total: number } | null = null;
  try {
    result = await listMembers({
      q: filters.q || undefined,
      arsip: filters.arsip,
      limit: PAGE_SIZE,
      offset: (filters.page - 1) * PAGE_SIZE,
    });
  } catch {
    result = null;
  }

  if (result === null) {
    return (
      <div className="flex flex-col gap-3">
        <PageHeader title="Member" />
        <Card padded={16}>
          <div role="alert" className="flex flex-col items-start gap-1 py-6">
            <p className="text-md font-semibold text-ink">Gagal memuat member</p>
            <p className="max-w-md text-base text-ink-muted">
              Terjadi kendala saat mengambil data member. Coba lagi.
            </p>
            <div className="mt-2">
              <RetryButton />
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const rows: MemberTableItem[] = result.rows.map((m) => ({
    id: m.id,
    nama: m.nama,
    telepon: m.telepon,
    catatan: m.catatan,
    kunjungan: m.kunjungan,
    totalBelanja: m.totalBelanja,
    terakhir: terakhirLabel(m.terakhir),
    arsip: m.arsip,
  }));

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="Member"
        subtitle={`${result.total} member ${filters.arsip ? "diarsipkan" : "aktif"}`}
      />

      <MemberToolbar filters={filters} />

      <Card padded={0}>
        <MemberTable rows={rows} filtered={Boolean(filters.q || filters.arsip)} />
        {result.total > 0 ? <MemberPagination filters={filters} total={result.total} /> : null}
      </Card>
    </div>
  );
}
