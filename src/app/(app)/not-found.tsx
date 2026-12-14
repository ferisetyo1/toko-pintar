import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";

export default function AppNotFound() {
  return (
    <div className="py-6">
      <h1 className="sr-only">Halaman tidak ditemukan</h1>
      <EmptyState
        icon="search"
        title="Halaman tidak ditemukan"
        hint="Data yang kamu cari tidak ada, atau sudah dipindahkan."
        action={
          <Link
            href="/"
            className="inline-flex h-8 items-center rounded-sm border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2"
          >
            Kembali ke dashboard
          </Link>
        }
      />
    </div>
  );
}
