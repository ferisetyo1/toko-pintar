"use client";

import { cn } from "./cn";
import { Icon } from "./icon";

export type PaginationProps = {
  page: number;
  pageSize?: number;
  total: number;
  onPage: (page: number) => void;
  loading?: boolean;
  className?: string;
};

export function Pagination({
  page,
  pageSize = 50,
  total,
  onPage,
  loading = false,
  className,
}: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <nav
      aria-label="Navigasi halaman"
      className={cn("flex min-h-10 items-center justify-between gap-3 py-2", className)}
    >
      <p className={cn("text-xs text-ink-muted", loading && "opacity-60")}>
        {from}–{to} dari {total}
      </p>
      <div className={cn("flex items-center gap-1", loading && "opacity-60")}>
        <button
          type="button"
          aria-label="Halaman sebelumnya"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          className="inline-flex size-7 items-center justify-center rounded-sm border border-border bg-surface text-ink hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Icon name="chevron-left" size={14} />
        </button>
        <span className="min-w-12 text-center text-xs text-ink-muted tabular-nums">
          {page}/{pages}
        </span>
        <button
          type="button"
          aria-label="Halaman berikutnya"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
          className="inline-flex size-7 items-center justify-center rounded-sm border border-border bg-surface text-ink hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Icon name="chevron-right" size={14} />
        </button>
      </div>
    </nav>
  );
}
