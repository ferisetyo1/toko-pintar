import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "./cn";

export type StatCardProps = {
  label: string;
  value: ReactNode;
  /** Kept for call sites from 0.1.0; the card always renders 30px now. */
  size?: 28 | 34;
  delta?: string;
  deltaDir?: "up" | "down" | "none";
  hint?: string;
  href?: string;
  loading?: boolean;
  className?: string;
};

/** KPI card: 20px padding, 13px label, 30px figure, 12px note (design V4). */
export function StatCard({
  label,
  value,
  delta,
  deltaDir = "none",
  hint,
  href,
  loading = false,
  className,
}: StatCardProps) {
  const body = (
    <>
      <p className="truncate text-sm text-ink-muted">{label}</p>
      {loading ? (
        <div className="mt-2 h-8 w-24 animate-pulse rounded-sm bg-surface-3" aria-hidden="true" />
      ) : (
        <p className="mt-1 truncate text-2xl font-semibold tabular-nums text-ink">{value}</p>
      )}
      {delta || hint ? (
        <p className="mt-1 flex items-center gap-1 text-xs text-ink-subtle">
          {delta ? (
            <span
              className={cn(
                "font-medium",
                deltaDir === "up" && "text-success-ink",
                deltaDir === "down" && "text-danger-ink",
              )}
            >
              {delta}
            </span>
          ) : null}
          {hint ? <span className="truncate">{hint}</span> : null}
        </p>
      ) : null}
    </>
  );

  const classes = cn(
    "min-w-0 rounded-md border border-border bg-surface p-5",
    href && "transition-colors duration-[120ms] ease-out hover:border-border-strong",
    className,
  );

  if (href) {
    return (
      <Link href={href} className={classes}>
        {body}
      </Link>
    );
  }

  return <div className={classes}>{body}</div>;
}
