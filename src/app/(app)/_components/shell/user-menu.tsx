"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { Icon } from "@/components/ui/icon";

/**
 * `Keluar` posts to the logout server action (design §3.1). The action redirects,
 * so the result is intentionally ignored; the redirect is left un-swallowed so
 * Next performs the navigation.
 */
export function UserMenu({ userName }: { userName: string }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const monogram = userName.trim().charAt(0).toUpperCase() || "P";

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function signOut() {
    setPending(true);
    await logout();
  }

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-7 items-center gap-1.5 rounded-sm pr-1 pl-0.5 text-sm text-ink hover:bg-surface-2"
      >
        <span
          className="inline-flex size-7 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary-ink"
          aria-hidden="true"
        >
          {monogram}
        </span>
        <span className="max-w-28 truncate">{userName}</span>
        <Icon name="chevron-down" size={14} className="text-ink-muted" />
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute top-full right-0 z-50 mt-1 w-40 rounded-md border border-border bg-surface py-1 shadow-popover"
        >
          <p className="px-2 py-1 text-2xs text-ink-subtle">{userName}</p>
          <Link
            href="/pengaturan?tab=akun"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex h-8 items-center rounded-sm px-2 text-sm text-ink hover:bg-surface-2"
          >
            Ubah PIN
          </Link>
          <hr className="my-1 border-border-subtle" />
          <button
            type="button"
            role="menuitem"
            disabled={pending}
            onClick={signOut}
            className="flex h-8 w-full items-center gap-1.5 rounded-sm px-2 text-left text-sm text-ink hover:bg-surface-2 disabled:opacity-45"
          >
            <Icon name="log-out" size={14} className="text-ink-muted" />
            {pending ? "Keluar…" : "Keluar"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
