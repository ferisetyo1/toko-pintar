import { requireAccess } from '@/lib/auth'
import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/components/ui/cn";
import { listCategories, listComponentOptions, listProducts } from "@/lib/products";
import { PAGE_SIZE, readSearch } from "./_components/filters";
import { ProdukPagination } from "./_components/produk-pagination";
import { ProdukSkeleton } from "./_components/produk-skeleton";
import { ProdukToolbar } from "./_components/produk-toolbar";
import { RowMenu } from "./_components/row-menu";

export const metadata: Metadata = { title: "Produk" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ProdukPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAccess('produk')
  return (
    <Suspense fallback={<ProdukSkeleton />}>
      <ProdukContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ProdukContent({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams;
  const filters = readSearch(raw);
  const [{ rows, total }, categories, components] = await Promise.all([
    listProducts({
      q: filters.q || undefined,
      kategoriId: filters.kategori || undefined,
      lowStock: filters.lowStock,
      arsip: filters.arsip,
      limit: PAGE_SIZE,
      offset: (filters.page - 1) * PAGE_SIZE,
    }),
    listCategories(),
    listComponentOptions(),
  ]);

  const filtered = Boolean(filters.q || filters.kategori || filters.lowStock || filters.page > 1);

  return (
    <>
      <PageHeader
        title="Produk"
        subtitle={`${total} ${filters.arsip ? "diarsipkan" : "aktif"}`}
      />

      <ProdukToolbar
        filters={filters}
        categories={categories}
        components={components}
        openNew={raw.new === "1"}
      />

      <div className="mt-3 rounded-md border border-border bg-surface">
        <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Daftar produk</caption>
          <thead className="sticky top-0 z-10 bg-surface-2">
            <tr className="h-[var(--thead-h)]">
              <Th className="w-28">SKU</Th>
              <Th>Nama</Th>
              <Th className="w-36">Kategori</Th>
              <Th align="right" className="w-28">
                Jual
              </Th>
              <Th align="right" className="w-28">
                Modal
              </Th>
              <Th align="right" className="w-24">
                Stok
              </Th>
              <Th className="w-10">
                <span className="sr-only">Aksi</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-0">
                  {filtered ? (
                    <EmptyState
                      icon="search"
                      title="Produk tidak ditemukan"
                      hint="Coba kata kunci atau filter lain."
                      action={
                        <Link
                          href="/produk"
                          className="inline-flex h-8 items-center rounded-sm border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2"
                        >
                          Hapus filter
                        </Link>
                      }
                    />
                  ) : (
                    <EmptyState
                      icon="package"
                      title="Belum ada produk"
                      hint="Tambahkan produk pertama supaya bisa dijual di kasir."
                      action={
                        <Link
                          href="/produk?new=1"
                          className="inline-flex h-8 items-center gap-1 rounded-sm border border-primary bg-primary px-3 text-sm font-medium text-ink-inverse hover:bg-primary-hover"
                        >
                          <Icon name="plus" size={14} />
                          Tambah produk
                        </Link>
                      }
                    />
                  )}
                </td>
              </tr>
            ) : (
              rows.map((p) => {
                const low = p.stok <= p.stokMinimum;
                return (
                  <tr
                    key={p.id}
                    className="h-[var(--row-h)] border-b border-border-subtle last:border-b-0 hover:bg-surface-2"
                  >
                    <td className="px-2 font-mono text-xs whitespace-nowrap">{p.sku}</td>
                    <td className="max-w-0 truncate px-2">
                      <Link href={`/produk/${p.id}`} className="hover:underline">
                        {p.nama}
                      </Link>
                    </td>
                    <td className="truncate px-2 text-xs text-ink-muted">
                      {p.kategoriNama ?? "—"}
                    </td>
                    <td className="px-2 text-right">
                      <Money value={p.hargaJual} size={13} />
                    </td>
                    <td className="px-2 text-right">
                      <Money value={p.hargaModal} size={13} />
                    </td>
                    <td className="px-2 text-right whitespace-nowrap">
                      <span
                        className={cn(
                          "text-sm font-medium",
                          p.stok === 0
                            ? "text-danger-ink"
                            : low
                              ? "text-warning-ink"
                              : "text-ink",
                        )}
                      >
                        {p.stok}
                      </span>{" "}
                      <span className="text-2xs text-ink-muted">{p.satuan}</span>
                      {low ? (
                        <Icon
                          name="alert-triangle"
                          size={14}
                          label="Stok di bawah minimum"
                          className={cn(
                            "ml-1 inline-block align-[-2px]",
                            p.stok === 0 ? "text-danger-ink" : "text-warning-ink",
                          )}
                        />
                      ) : null}
                    </td>
                    <td className="px-1 text-right">
                      <RowMenu id={p.id} nama={p.nama} archived={p.arsip} />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        </div>
      </div>

      {total > 0 ? (
        <div aria-live="polite">
          <ProdukPagination filters={filters} total={total} />
        </div>
      ) : null}
    </>
  );
}

function Th({
  children,
  align = "left",
  className,
}: {
  children: React.ReactNode;
  align?: "left" | "right";
  className?: string;
}) {
  return (
    <th
      scope="col"
      className={cn(
        "px-2 text-2xs font-medium tracking-[0.04em] whitespace-nowrap text-ink-muted uppercase",
        align === "right" ? "text-right" : "text-left",
        className,
      )}
    >
      {children}
    </th>
  );
}
