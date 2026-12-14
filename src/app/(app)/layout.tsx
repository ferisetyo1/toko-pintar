import { getSettings } from "@/lib/settings";
import { requireSession } from "@/lib/auth";
import { businessDate, formatTanggal } from "@/lib/date";
import { Sidebar } from "./_components/shell/sidebar";
import { TopBar } from "./_components/shell/top-bar";
import { SkipLink } from "./_components/shell/skip-link";

export const maxDuration = 15;

/**
 * The shell is gated on the session cookie and the shop row, so there is no
 * static shell to ship first: this segment blocks on purpose (ADR 0002).
 */
export const instant = false;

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
  const today = formatTanggal(businessDate());

  return (
    <div className="flex h-dvh min-w-0 overflow-hidden bg-bg">
      <SkipLink />
      <Sidebar shopName={shopName} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar date={today} userName={userName} />
        <main
          id="main"
          className="min-h-0 min-w-0 flex-1 overflow-y-auto px-[var(--content-gutter)] py-4"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
