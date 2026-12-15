"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { SearchInput } from "@/components/ui/search-input";
import { Select } from "@/components/ui/select";
import { Toolbar } from "@/components/ui/toolbar";
import { cn } from "@/components/ui/cn";
import type { CategoryRow } from "@/lib/products";
import { CategoryModal } from "./category-modal";
import { CreateProductModal } from "./create-product-modal";
import { produkHref, type ProdukSearch } from "./filters";

const chip =
  "inline-flex h-8 items-center gap-1 rounded-sm border px-2 text-xs font-medium transition-colors duration-[120ms]";

export function ProdukToolbar({
  filters,
  categories,
  components,
  openNew,
}: {
  filters: ProdukSearch;
  categories: CategoryRow[];
  components: { id: string; nama: string; sku: string; satuan: string; stok: number }[];
  openNew: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(filters.q);
  const [showCreate, setShowCreate] = useState(openNew);
  const [showKategori, setShowKategori] = useState(false);

  // Server truth wins after a refresh; adjust during render instead of in an effect.
  const [seenQ, setSeenQ] = useState(filters.q);
  if (filters.q !== seenQ) {
    setSeenQ(filters.q);
    setQ(filters.q);
  }

  const sig = categories.map((c) => `${c.id}:${c.nama}`).join("|");
  const [seenSig, setSeenSig] = useState(sig);
  const [categoryOptions, setCategoryOptions] = useState(categories);
  if (sig !== seenSig) {
    setSeenSig(sig);
    setCategoryOptions(categories);
  }

  // Debounced server-side search: the list itself never filters on the client.
  useEffect(() => {
    if (q === filters.q) return;
    const t = setTimeout(() => {
      startTransition(() => {
        router.replace(
          produkHref({
            q,
            kategori: filters.kategori,
            lowStock: filters.lowStock,
            arsip: filters.arsip,
          }),
        );
      });
    }, 300);
    return () => clearTimeout(t);
  }, [q, filters.q, filters.kategori, filters.lowStock, filters.arsip, router, startTransition]);

  function go(next: Partial<ProdukSearch>) {
    startTransition(() =>
      router.replace(
        produkHref({
          q: filters.q,
          kategori: filters.kategori,
          lowStock: filters.lowStock,
          arsip: filters.arsip,
          ...next,
        }),
      ),
    );
  }

  function closeCreate() {
    setShowCreate(false);
    if (openNew) router.replace(produkHref(filters));
  }

  return (
    <>
      <Toolbar>
        <SearchInput
          aria-label="Cari nama atau SKU"
          placeholder="Cari nama atau SKU"
          className="w-60 shrink-0"
          value={q}
          onChange={setQ}
        />

        <div className="w-40 shrink-0">
          <label htmlFor="filter-kategori" className="sr-only">
            Kategori
          </label>
          <Select
            id="filter-kategori"
            value={filters.kategori}
            placeholder="Semua kategori"
            options={categoryOptions.map((c) => ({ value: c.id, label: c.nama }))}
            onChange={(e) => go({ kategori: e.target.value })}
          />
        </div>

        <Link
          href={produkHref({
            q: filters.q,
            kategori: filters.kategori,
            arsip: filters.arsip,
            lowStock: !filters.lowStock,
          })}
          aria-current={filters.lowStock ? "true" : undefined}
          className={cn(
            chip,
            filters.lowStock
              ? "border-warning bg-warning-soft text-warning-ink"
              : "border-border bg-surface text-ink hover:bg-surface-2",
          )}
        >
          <Icon name="alert-triangle" size={14} />
          Stok rendah
        </Link>

        <Link
          href={produkHref({
            q: filters.q,
            kategori: filters.kategori,
            lowStock: filters.lowStock,
            arsip: !filters.arsip,
          })}
          aria-current={filters.arsip ? "true" : undefined}
          className={cn(
            chip,
            filters.arsip
              ? "border-primary bg-primary-soft text-primary-ink"
              : "border-border bg-surface text-ink-muted hover:bg-surface-2",
          )}
        >
          Arsip
        </Link>

        <div className="flex-1" />

        <Button
          size="md"
          iconLeft={<Icon name="filter" size={14} />}
          onClick={() => setShowKategori(true)}
        >
          Kategori
        </Button>
        <Button
          size="md"
          variant="primary"
          iconLeft={<Icon name="plus" size={14} />}
          loading={pending}
          onClick={() => setShowCreate(true)}
        >
          Tambah produk
        </Button>
      </Toolbar>

      <CreateProductModal
        open={showCreate}
        onClose={closeCreate}
        categories={categoryOptions.map((c) => ({ id: c.id, nama: c.nama }))}
        components={components}
      />
      <CategoryModal
        open={showKategori}
        onClose={() => setShowKategori(false)}
        categories={categoryOptions}
      />
    </>
  );
}
