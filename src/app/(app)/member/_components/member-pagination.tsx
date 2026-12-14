"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Pagination } from "@/components/ui/pagination";
import { memberHref, type MemberSearch } from "./filters";

export function MemberPagination({ filters, total }: { filters: MemberSearch; total: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Pagination
      className="border-t border-border-subtle px-3"
      page={filters.page}
      total={total}
      loading={pending}
      onPage={(page) => startTransition(() => router.push(memberHref({ ...filters, page })))}
    />
  );
}
