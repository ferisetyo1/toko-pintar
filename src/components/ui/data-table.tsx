"use client";

import { useState, type ReactNode } from "react";
import { cn } from "./cn";
import { Icon } from "./icon";
import { Skeleton } from "./skeleton";

export type DataTableColumn<T> = {
  key: string;
  header: string;
  align?: "left" | "right";
  width?: string;
  sortable?: boolean;
  mono?: boolean;
  render?: (row: T) => ReactNode;
};

export type DataTableProps<T> = {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** Visually hidden table caption — required for screen readers (design §9). */
  caption: string;
  loading?: boolean;
  empty?: ReactNode;
  stickyHeader?: boolean;
  rowHeight?: 34 | 44 | 56;
  onRowClick?: (row: T) => void;
  rowActions?: (row: T) => ReactNode;
  selectedKey?: string;
  className?: string;
};

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  loading = false,
  empty,
  stickyHeader = true,
  rowHeight = 56,
  onRowClick,
  rowActions,
  selectedKey,
  className,
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [dir, setDir] = useState<"asc" | "desc">("asc");

  const sorted = (() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortable) return rows;
    return [...rows].sort((a, b) => {
      const av = (a as Record<string, unknown>)[sortKey];
      const bv = (b as Record<string, unknown>)[sortKey];
      if (av === bv) return 0;
      const cmp = String(av ?? "").localeCompare(String(bv ?? ""), "id", { numeric: true });
      return dir === "asc" ? cmp : -cmp;
    });
  })();

  function toggle(key: string) {
    if (sortKey === key) setDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setDir("asc");
    }
  }

  return (
    <div className={cn("w-full overflow-x-auto", className)}>
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className={cn("bg-surface", stickyHeader && "sticky top-0 z-10")}>
          <tr className="h-9">
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                style={col.width ? { width: col.width } : undefined}
                aria-sort={
                  sortKey === col.key ? (dir === "asc" ? "ascending" : "descending") : undefined
                }
                className={cn(
                  "border-b border-border px-3 text-2xs font-semibold tracking-[0.04em] whitespace-nowrap text-ink-subtle uppercase",
                  col.align === "right" ? "text-right" : "text-left",
                )}
              >
                {col.sortable ? (
                  <button
                    type="button"
                    onClick={() => toggle(col.key)}
                    className="inline-flex items-center gap-1 uppercase hover:text-ink"
                  >
                    {col.header}
                    <Icon
                      name="chevron-down"
                      size={14}
                      className={cn(
                        "transition-transform duration-[120ms]",
                        sortKey === col.key && dir === "desc" && "rotate-180",
                        sortKey !== col.key && "opacity-40",
                      )}
                    />
                  </button>
                ) : (
                  col.header
                )}
              </th>
            ))}
            {rowActions ? (
              <th scope="col" className="w-10 px-2">
                <span className="sr-only">Aksi</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td colSpan={columns.length + (rowActions ? 1 : 0)} className="p-0">
                <Skeleton variant="row" count={8} />
              </td>
            </tr>
          ) : sorted.length === 0 ? (
            <tr>
              <td colSpan={columns.length + (rowActions ? 1 : 0)}>{empty}</td>
            </tr>
          ) : (
            sorted.map((row) => {
              const key = rowKey(row);
              return (
                <tr
                  key={key}
                  tabIndex={onRowClick ? 0 : undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  onKeyDown={
                    onRowClick
                      ? (e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onRowClick(row);
                          }
                        }
                      : undefined
                  }
                  className={cn(
                    "border-b border-border-subtle last:border-b-0",
                    onRowClick && "cursor-pointer hover:bg-surface-2",
                    selectedKey === key && "bg-primary-soft",
                    rowHeight === 56 ? "h-14" : rowHeight === 44 ? "h-11" : "h-[34px]",
                  )}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        "px-3 py-2 align-middle",
                        col.align === "right" ? "text-right tabular-nums" : "text-left",
                        col.mono && "font-mono text-xs",
                      )}
                    >
                      {col.render
                        ? col.render(row)
                        : String((row as Record<string, unknown>)[col.key] ?? "—")}
                    </td>
                  ))}
                  {rowActions ? (
                    <td className="px-1 text-right" onClick={(e) => e.stopPropagation()}>
                      {rowActions(row)}
                    </td>
                  ) : null}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
