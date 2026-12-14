"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { archiveProduct, unarchiveProduct } from "@/app/actions/products";

export function ArchiveProductButton({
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
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Restore is not destructive (archive is one click away), so no confirm.
  async function restore() {
    if (pending) return;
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

  if (archived) {
    return (
      <>
        <Button size="md" loading={pending} onClick={() => void restore()}>
          Pulihkan
        </Button>
        {error ? (
          <p role="alert" className="text-xs text-danger-ink">
            {error}
          </p>
        ) : null}
      </>
    );
  }

  return (
    <>
      <Button size="md" variant="dangerGhost" onClick={() => setOpen(true)}>
        Arsipkan
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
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
    </>
  );
}
