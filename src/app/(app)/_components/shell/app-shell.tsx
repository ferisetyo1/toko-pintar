"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { Role } from "@/lib/roles";
import { Sidebar, type ShellBadges } from "./sidebar";
import { TopBar } from "./top-bar";

/**
 * Responsive shell: below lg the sidebar is an off-canvas drawer opened by the
 * top-bar menu button; on desktop it keeps its collapse rail.
 */
export function AppShell({
  shopName,
  role,
  nama,
  date,
  kas,
  badges,
  children,
}: {
  shopName: string;
  role: Role;
  nama: string;
  date: string;
  kas: string;
  badges: ShellBadges;
  children: ReactNode;
}) {
  const pathname = usePathname();
  // Tied to the pathname that opened it, so navigating closes the drawer
  // without a setState-in-effect.
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;
  const setOpen = (next: boolean) => setOpenPath(next ? pathname : null);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpenPath(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="flex h-dvh min-w-0 overflow-hidden bg-bg">
      <Sidebar
        shopName={shopName}
        role={role}
        badges={badges}
        mobileOpen={open}
        onClose={() => setOpen(false)}
      />
      {open ? (
        <button
          type="button"
          aria-label="Tutup menu"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 bg-[rgb(17_24_39/0.4)] lg:hidden"
        />
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="mx-auto w-full max-w-[var(--content-max)] shrink-0">
          <TopBar
            date={date}
            kas={kas}
            nama={nama}
            role={role}
            onMenu={() => setOpen(true)}
          />
        </div>
        <main id="main" className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[var(--content-max)] px-[var(--content-gutter)] pt-2 pb-10">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
