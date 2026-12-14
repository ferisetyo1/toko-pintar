"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : null;

  return (
    <div className="flex flex-col items-start gap-2 py-10">
      <h1 className="text-lg font-semibold text-ink">Gagal memuat halaman</h1>
      <p className="max-w-md text-base text-ink-muted">
        Terjadi kendala saat mengambil data. Coba lagi; bila tetap gagal, muat ulang halaman.
      </p>
      {digest ? <p className="font-mono text-xs text-ink-subtle">Kode: {digest}</p> : null}
      <div className="mt-2 flex items-center gap-2">
        <Button variant="primary" size="lg" onClick={() => retry()}>
          Coba lagi
        </Button>
        <Link
          href="/"
          className="inline-flex h-10 items-center rounded-sm border border-border bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-2"
        >
          Ke dashboard
        </Link>
      </div>
    </div>
  );
}
