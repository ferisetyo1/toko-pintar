"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Pagination } from "@/components/ui/pagination";
import { produkHref, type ProdukSearch } from "./filters";

export function ProdukPagination({ filters, total }: { filters: ProdukSearch; total: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Pagination
      page={filters.page}
      total={total}
      loading={pending}
      onPage={(page) => startTransition(() => router.push(produkHref({ ...filters, page })))}
    />
  );
}
