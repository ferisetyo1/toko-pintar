"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { NavItem } from "@/components/ui/nav-item";
import { IconButton } from "@/components/ui/icon-button";
import { can, ROLE_LABEL, type Area, type Role } from "@/lib/roles";
import { cn } from "@/components/ui/cn";

const STORAGE_KEY = "tp.sidebar";
const CHANGE_EVENT = "tp:sidebar";

export type ShellBadges = {
  transaksi?: number;
  stok?: number;
  kasbon?: number;
};

const ITEMS: { href: string; label: string; area: Area; badge?: keyof ShellBadges }[] = [
  { href: "/", label: "Dashboard", area: "dashboard" },
  { href: "/kasir", label: "Kasir", area: "kasir" },
  { href: "/transaksi", label: "Transaksi", area: "transaksi", badge: "transaksi" },
  { href: "/produk", label: "Produk", area: "produk" },
  { href: "/stok", label: "Stok", area: "stok", badge: "stok" },
  { href: "/kas", label: "Kas", area: "kas" },
  { href: "/kasbon", label: "Kasbon", area: "kasbon", badge: "kasbon" },
  { href: "/member", label: "Member", area: "member" },
  { href: "/laporan", label: "Laporan", area: "laporan" },
  { href: "/pengaturan", label: "Pengaturan", area: "pengaturan" },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Default expanded at ≥1280px, collapsed 1024–1279px; an explicit choice sticks. */
function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  window.addEventListener("resize", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
    window.removeEventListener("resize", onChange);
  };
}

function getSnapshot(): boolean {
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === "collapsed") return true;
  if (stored === "expanded") return false;
  return window.innerWidth < 1280;
}

/** The server has no viewport: render expanded, hydrate to the real value. */
function getServerSnapshot(): boolean {
  return false;
}

export function Sidebar({
  shopName,
  role,
  badges = {},
}: {
  shopName: string;
  role: Role;
  badges?: ShellBadges;
}) {
  const activePath = usePathname();
  const collapsed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const items = ITEMS.filter((item) => can(role, item.area));

  function toggle() {
    window.localStorage.setItem(STORAGE_KEY, collapsed ? "expanded" : "collapsed");
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }

  const monogram = shopName.trim().charAt(0).toUpperCase() || "T";

  return (
    <aside
      className={cn(
        "flex h-dvh shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-[120ms] ease-out",
        collapsed ? "w-[var(--rail-w)]" : "w-[var(--sidebar-w)]",
      )}
    >
      <div className={cn("flex shrink-0 items-center gap-3 py-5", collapsed ? "justify-center px-2" : "px-4")}>
        <span
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary text-sm font-bold text-ink-inverse"
          aria-hidden="true"
        >
          {monogram}
        </span>
        {collapsed ? null : (
          <div className="min-w-0">
            <p className="truncate text-md font-semibold text-ink">{shopName}</p>
            <p className="truncate text-xs text-ink-subtle">{ROLE_LABEL[role]}</p>
          </div>
        )}
      </div>

      <nav aria-label="Navigasi utama" className="min-h-0 flex-1 overflow-y-auto px-3 pb-2">
        <ul className="flex flex-col gap-0.5">
          {items.map((item) => (
            <NavItem
              key={item.href}
              href={item.href}
              label={item.label}
              active={isActive(activePath, item.href)}
              collapsed={collapsed}
              badge={item.badge ? badges[item.badge] : undefined}
              badgeTone={item.badge === "stok" ? "warning" : "neutral"}
            />
          ))}
        </ul>
      </nav>

      <div
        className={cn(
          "flex h-12 shrink-0 items-center border-t border-border-subtle",
          collapsed ? "justify-center px-2" : "justify-between px-4",
        )}
      >
        <IconButton
          icon="panel-left"
          label={collapsed ? "Lebarkan sidebar" : "Sempitkan sidebar"}
          aria-expanded={!collapsed}
          onClick={toggle}
        />
        {collapsed ? null : <span className="text-2xs text-ink-subtle">v0.2.0</span>}
      </div>
    </aside>
  );
}
