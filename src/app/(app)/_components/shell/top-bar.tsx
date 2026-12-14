"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/components/ui/cn";
import { UserMenu } from "./user-menu";

const LABELS: Record<string, string> = {
  kasir: "Kasir",
  transaksi: "Transaksi",
  produk: "Produk",
  stok: "Stok",
  kas: "Kas",
  kasbon: "Kasbon",
  member: "Member",
  laporan: "Laporan",
  pengaturan: "Pengaturan",
  kulakan: "Kulakan",
  opname: "Opname",
};

function crumbs(pathname: string): string[] {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) return ["Dashboard"];
  return parts.map((part) => LABELS[part] ?? part);
}

export function TopBar({
  date,
  kas,
  userName,
}: {
  /** Business date, already formatted: "14 Des 2026". */
  date: string;
  /** Pre-formatted kas balance from the kas module; null until ticket 07 wires it. */
  kas?: string | null;
  userName: string;
}) {
  const pathname = usePathname();
  const parts = crumbs(pathname);
  const negative = typeof kas === "string" && kas.trim().startsWith("-");

  return (
    <header className="flex h-[var(--topbar-h)] shrink-0 items-center gap-3 border-b border-border bg-surface px-4">
      <nav aria-label="Breadcrumb" className="min-w-0">
        <ol className="flex min-w-0 items-center gap-1 text-sm font-medium">
          {parts.map((part, i) => (
            <li key={`${part}-${i}`} className="flex min-w-0 items-center gap-1">
              {i > 0 ? (
                <Icon name="chevron-right" size={14} className="shrink-0 text-ink-subtle" />
              ) : null}
              <span
                className={cn(
                  "truncate",
                  i === parts.length - 1 ? "text-ink-muted" : "text-ink",
                )}
                aria-current={i === parts.length - 1 ? "page" : undefined}
              >
                {part}
              </span>
            </li>
          ))}
        </ol>
      </nav>

      <div className="flex-1" />

      <span className="inline-flex h-7 items-center gap-1.5 rounded-sm bg-surface-2 px-2 text-xs text-ink-muted tabular-nums">
        <Icon name="calendar" size={14} />
        <span className="hidden sm:inline">Hari ini ·</span>
        {date}
      </span>

      <Link
        href="/kas"
        className={cn(
          "inline-flex h-7 items-center gap-1.5 rounded-sm bg-surface-2 px-2 text-xs tabular-nums hover:bg-surface-3",
          negative ? "text-danger-ink" : "text-ink",
        )}
        aria-label={kas ? `Saldo kas ${kas}` : "Buka buku kas"}
      >
        <Icon name="wallet" size={14} className="text-ink-muted" />
        {kas ?? "Kas"}
      </Link>

      <UserMenu userName={userName} />
    </header>
  );
}
