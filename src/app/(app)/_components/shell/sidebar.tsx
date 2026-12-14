"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { NavItem } from "@/components/ui/nav-item";
import { IconButton } from "@/components/ui/icon-button";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/components/ui/cn";
import type { IconName } from "@/components/ui/icon";

const STORAGE_KEY = "tp.sidebar";
const CHANGE_EVENT = "tp:sidebar";

export type ShellBadges = {
  transaksi?: number;
  stok?: number;
  kasbon?: number;
};

const ITEMS: { href: string; label: string; icon: IconName; badge?: keyof ShellBadges }[] = [
  { href: "/", label: "Dashboard", icon: "layout-dashboard" },
  { href: "/kasir", label: "Kasir", icon: "shopping-cart" },
  { href: "/transaksi", label: "Transaksi", icon: "receipt", badge: "transaksi" },
  { href: "/produk", label: "Produk", icon: "package" },
  { href: "/stok", label: "Stok", icon: "boxes", badge: "stok" },
  { href: "/kas", label: "Kas", icon: "wallet" },
  { href: "/kasbon", label: "Kasbon", icon: "hand-coins", badge: "kasbon" },
  { href: "/member", label: "Member", icon: "users" },
  { href: "/laporan", label: "Laporan", icon: "chart-bar" },
  { href: "/pengaturan", label: "Pengaturan", icon: "settings" },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Default expanded ≥1280px, collapsed 1024–1279px; an explicit choice sticks. */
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

export function Sidebar({ shopName, badges = {} }: { shopName: string; badges?: ShellBadges }) {
  const activePath = usePathname();
  const collapsed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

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
      <div
        className={cn(
          "flex h-14 shrink-0 items-center gap-2 border-b border-border-subtle",
          collapsed ? "justify-center px-2" : "px-3",
        )}
      >
        {collapsed ? (
          <span
            className="inline-flex size-7 items-center justify-center rounded-sm bg-primary-soft text-sm font-semibold text-primary-ink"
            aria-hidden="true"
          >
            {monogram}
          </span>
        ) : (
          <div className="min-w-0">
            <p className="text-2xs font-medium tracking-[0.04em] text-ink-subtle uppercase">Toko</p>
            <p className="line-clamp-2 text-sm leading-[18px] font-semibold text-ink">{shopName}</p>
          </div>
        )}
      </div>

      <nav aria-label="Navigasi utama" className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        <ul className="flex flex-col gap-0.5">
          {ITEMS.map((item) => (
            <NavItem
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              active={isActive(activePath, item.href)}
              collapsed={collapsed}
              badge={item.badge ? badges[item.badge] : undefined}
              badgeDot={item.badge === "stok" && (badges.stok ?? 0) > 0}
            />
          ))}
        </ul>
      </nav>

      <div
        className={cn(
          "flex h-10 shrink-0 items-center border-t border-border-subtle",
          collapsed ? "justify-center px-2" : "justify-between px-3",
        )}
      >
        <IconButton
          icon="panel-left"
          label={collapsed ? "Lebarkan sidebar" : "Sempitkan sidebar"}
          aria-expanded={!collapsed}
          onClick={toggle}
        />
        {collapsed ? null : (
          <span className="flex items-center gap-1 text-2xs text-ink-subtle">
            <Icon name="check" size={14} className="opacity-0" />
            v1.0
          </span>
        )}
      </div>
    </aside>
  );
}
