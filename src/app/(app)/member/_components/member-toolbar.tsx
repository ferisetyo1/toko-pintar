"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { SearchInput } from "@/components/ui/search-input";
import { Toolbar } from "@/components/ui/toolbar";
import { cn } from "@/components/ui/cn";
import { memberHref, type MemberSearch } from "./filters";
import { MemberFormModal } from "./member-form-modal";

const chip =
  "inline-flex h-8 items-center gap-1 rounded-sm border px-2 text-xs font-medium transition-colors duration-[120ms]";

export function MemberToolbar({ filters }: { filters: MemberSearch }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(filters.q);
  const [showAdd, setShowAdd] = useState(false);

  // Server truth wins after a refresh; adjust during render instead of in an effect.
  const [seenQ, setSeenQ] = useState(filters.q);
  if (filters.q !== seenQ) {
    setSeenQ(filters.q);
    setQ(filters.q);
  }

  // Debounced server-side search: the list itself never filters on the client.
  const serverQ = filters.q;
  const arsip = filters.arsip;
  useEffect(() => {
    if (q === serverQ) return;
    const t = setTimeout(() => {
      startTransition(() => {
        router.replace(memberHref({ q, arsip, page: 1 }), { scroll: false });
      });
    }, 250);
    return () => clearTimeout(t);
  }, [q, serverQ, arsip, router, startTransition]);

  return (
    <>
      <Toolbar>
        <SearchInput
          aria-label="Cari nama atau telepon member"
          placeholder="Cari nama atau telepon"
          className="w-60 shrink-0"
          value={q}
          onChange={setQ}
        />

        <Link
          href={memberHref({ q, arsip: !arsip, page: 1 })}
          aria-current={arsip ? "true" : undefined}
          className={cn(
            chip,
            arsip
              ? "border-primary bg-primary-soft text-primary-ink"
              : "border-border bg-surface text-ink-muted hover:bg-surface-2",
          )}
        >
          Arsip
        </Link>

        <div className="flex-1" />

        <Button
          size="md"
          variant="primary"
          iconLeft={<Icon name="plus" size={14} />}
          loading={pending}
          onClick={() => setShowAdd(true)}
        >
          Tambah member
        </Button>
      </Toolbar>

      {showAdd ? <MemberFormModal onClose={() => setShowAdd(false)} /> : null}
    </>
  );
}
