"use client";

import Link from "next/link";
import { IconButton } from "@/components/ui/icon-button";
import { ROLE_LABEL, type Role } from "@/lib/roles";
import { LogoutButton } from "./logout-button";

export function TopBar({
  date,
  kas,
  nama,
  role,
  onMenu,
}: {
  /** Business date, already formatted: "14 Des 2026". */
  date: string;
  /** Pre-formatted kas balance from the kas module. */
  kas?: string | null;
  nama: string;
  role: Role;
  onMenu?: () => void;
}) {
  const monogram = nama.trim().charAt(0).toUpperCase() || "P";

  return (
    <header className="flex h-[var(--topbar-h)] shrink-0 items-center gap-2 px-[var(--content-gutter)]">
      <span className="lg:hidden">
        <IconButton
          icon="menu"
          label="Buka menu"
          size={44}
          variant="outline"
          onClick={onMenu}
        />
      </span>
      <Link
        href="/pengaturan?tab=akun"
        className="flex min-w-0 items-center gap-2.5 rounded-[10px] py-1 pr-2 hover:bg-surface-2"
      >
        <span
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary-ink"
          aria-hidden="true"
        >
          {monogram}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-base font-semibold text-ink">{nama}</span>
          <span className="block truncate text-xs text-ink-subtle">{ROLE_LABEL[role]}</span>
        </span>
      </Link>

      <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-4">
        <p className="hidden text-sm text-ink-muted md:block">{date}</p>
        <p className="hidden text-sm text-ink-muted lg:block">
          Kas{" "}
          <Link href="/kas" className="font-medium text-ink tabular-nums hover:text-primary-ink">
            {kas ?? "—"}
          </Link>
        </p>
        <LogoutButton />
      </div>
    </header>
  );
}
