"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { setCustomerArchived } from "@/app/actions/pelanggan";
import { MemberFormModal, type MemberForm } from "./member-form-modal";

/** Row menu: aria-haspopup menu, always visible (no hover-only affordance). */
export function MemberRowMenu({ member }: { member: MemberForm & { arsip: boolean } }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);

  async function restore() {
    if (pending) return;
    setOpen(false);
    setPending(true);
    setError(null);
    const res = await setCustomerArchived({ id: member.id, arsip: false });
    setPending(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={wrap} className="relative inline-flex">
      <button
        type="button"
        aria-label={`Aksi untuk ${member.nama}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex size-7 items-center justify-center rounded-sm border border-transparent text-ink-muted hover:bg-surface-2 hover:text-ink"
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {error ? (
        <span role="alert" className="sr-only">
          {error}
        </span>
      ) : null}

      {open ? (
        <div
          role="menu"
          aria-label={`Aksi ${member.nama}`}
          className="absolute top-full right-0 z-20 mt-1 flex min-w-44 flex-col rounded-md border border-border bg-surface py-1 shadow-popover"
        >
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              setOpen(false);
              setEditing(true);
            }}
            className="px-3 py-1.5 text-left text-sm text-ink hover:bg-surface-2"
          >
            Edit
          </button>
          <Link
            role="menuitem"
            href={`/transaksi?member=${member.id}`}
            className="px-3 py-1.5 text-left text-sm text-ink hover:bg-surface-2"
          >
            Lihat transaksi
          </Link>
          {member.arsip ? (
            <button
              role="menuitem"
              type="button"
              disabled={pending}
              onClick={() => void restore()}
              className="px-3 py-1.5 text-left text-sm text-ink hover:bg-surface-2 disabled:opacity-45"
            >
              Pulihkan
            </button>
          ) : (
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                setOpen(false);
                setConfirm(true);
              }}
              className="px-3 py-1.5 text-left text-sm text-danger-ink hover:bg-danger-soft"
            >
              Arsipkan
            </button>
          )}
        </div>
      ) : null}

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Arsipkan member"
        confirmLabel="Arsipkan"
        body={`Arsipkan ${member.nama}? Member arsip hilang dari kasir dan daftar aktif, riwayat transaksi tetap utuh.`}
        onConfirm={async () => {
          const res = await setCustomerArchived({ id: member.id, arsip: true });
          if (!res.ok) return { ok: false, message: res.error };
          router.refresh();
          return { ok: true };
        }}
      />

      {editing ? (
        <MemberFormModal member={member} onClose={() => setEditing(false)} />
      ) : null}
    </div>
  );
}
