import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "./cn";

export type StatCardProps = {
  label: string;
  value: ReactNode;
  size?: 28 | 34;
  delta?: string;
  deltaDir?: "up" | "down" | "none";
  hint?: string;
  href?: string;
  loading?: boolean;
  className?: string;
};

export function StatCard({
  label,
  value,
  size = 28,
  delta,
  deltaDir = "none",
  hint,
  href,
  loading = false,
  className,
}: StatCardProps) {
  const body = (
    <>
      <p className="text-2xs font-medium tracking-[0.04em] text-ink-muted uppercase">{label}</p>
      {loading ? (
        <div className="mt-2 h-8 w-24 animate-pulse rounded-sm bg-surface-3" aria-hidden="true" />
      ) : (
        <p
          className={cn(
            "truncate font-semibold tabular-nums text-ink",
            size === 34 ? "text-2xl" : "text-xl",
          )}
        >
          {value}
        </p>
      )}
      {delta || hint ? (
        <p className="mt-0.5 flex items-center gap-1 text-2xs text-ink-muted">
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
    "min-w-0 rounded-md border border-border bg-surface p-4",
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
