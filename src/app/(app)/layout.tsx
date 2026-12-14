import { getSettings } from "@/lib/settings";
import { requireSession } from "@/lib/auth";
import { businessDate, formatTanggal } from "@/lib/date";
import { readBatch, sql } from "@/lib/db";
import { formatRupiah } from "@/lib/money";
import { ToastProvider } from "@/components/ui/toast";
import { Sidebar } from "./_components/shell/sidebar";
import { TopBar } from "./_components/shell/top-bar";
import { SkipLink } from "./_components/shell/skip-link";
import { FocusMain } from "./_components/shell/focus-main";

interface ShellRow {
  kas: string;
  transaksi: number;
  stok: number;
  kasbon: number;
}

/** Top-bar kas chip + the three sidebar badges, from one read snapshot. */
async function shellNumbers(tanggal: string): Promise<ShellRow> {
  const [rows] = (await readBatch([
    sql`select
          (select coalesce(sum(case arah when 'masuk' then nominal else -nominal end), 0)::bigint
             from kas_entries) as kas,
          (select count(*)::int from sales
            where tanggal = ${tanggal}::date and status = 'selesai') as transaksi,
          (select count(*)::int from products
            where not arsip and stok <= stok_minimum) as stok,
          (select count(*)::int from kasbons where status = 'aktif') as kasbon`,
  ])) as unknown as ShellRow[][];
  return rows[0];
}

export const maxDuration = 15;
/**
 * Server gate (ADR 0002): proxy is optimistic only; this call is the real check.
 * Child pages are owned by other tickets — the layout assumes nothing beyond
 * rendering `children` inside `<main id="main">`.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireSession();
  const settings = await getSettings();

  const shopName = settings?.namaToko || "Toko Pintar";
  const userName = settings?.kasirNama || "pemilik";
  const todayIso = businessDate();
  const today = formatTanggal(todayIso);
  const shell = await shellNumbers(todayIso);

  return (
    <ToastProvider>
      <div className="flex h-dvh min-w-0 overflow-hidden bg-bg">
        <SkipLink />
        <FocusMain />
        <Sidebar
          shopName={shopName}
          badges={{ transaksi: shell.transaksi, stok: shell.stok, kasbon: shell.kasbon }}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar date={today} kas={formatRupiah(shell.kas)} userName={userName} />
          <main
            id="main"
            className="min-h-0 min-w-0 flex-1 overflow-y-auto px-[var(--content-gutter)] py-4"
          >
            {children}
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
