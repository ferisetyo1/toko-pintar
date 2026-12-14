"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { archiveProduct, unarchiveProduct } from "@/app/actions/products";

/** Row menu: aria-haspopup menu, always visible (no hover-only affordance). */
export function RowMenu({
  id,
  nama,
  archived = false,
}: {
  id: string;
  nama: string;
  archived?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);

  async function restore() {
    if (pending) return;
    setOpen(false);
    setPending(true);
    setError(null);
    const res = await unarchiveProduct({ id });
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
        aria-label={`Aksi untuk ${nama}`}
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
          aria-label={`Aksi ${nama}`}
          className="absolute top-full right-0 z-20 mt-1 flex min-w-40 flex-col rounded-md border border-border bg-surface py-1 shadow-popover"
        >
          <Link
            role="menuitem"
            href={`/produk/${id}`}
            className="px-3 py-1.5 text-left text-sm text-ink hover:bg-surface-2"
          >
            Ubah
          </Link>
          <Link
            role="menuitem"
            href={`/produk/${id}#pergerakan`}
            className="px-3 py-1.5 text-left text-sm text-ink hover:bg-surface-2"
          >
            Riwayat stok
          </Link>
          {archived ? (
            <button
              role="menuitem"
              type="button"
              onClick={() => void restore()}
              className="px-3 py-1.5 text-left text-sm text-ink hover:bg-surface-2"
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
        title="Arsipkan produk"
        confirmLabel="Arsipkan"
        body={`Arsipkan ${nama}? Produk arsip hilang dari kasir, riwayat tetap utuh.`}
        onConfirm={async () => {
          const res = await archiveProduct({ id });
          if (!res.ok) return { ok: false, message: res.error };
          router.refresh();
          return { ok: true };
        }}
      />
    </div>
  );
}
