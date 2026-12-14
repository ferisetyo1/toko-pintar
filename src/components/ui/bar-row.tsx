import type { ReactNode } from "react";
import { cn } from "./cn";

export type BarRowProps = {
  value: number;
  max: number;
  tone?: "primary" | "success" | "warning" | "danger";
  label?: ReactNode;
  valueLabel?: ReactNode;
  className?: string;
};

const FILL = {
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
} as const;

/** Report bar: 4px track in surface-2, fill is a div — no chart library. */
export function BarRow({ value, max, tone = "primary", label, valueLabel, className }: BarRowProps) {
  const pct = max <= 0 ? 0 : Math.min(100, Math.max(0, (value / max) * 100));

  return (
    <div className={cn("flex items-center gap-2", className)}>
      {label ? <span className="w-28 shrink-0 truncate text-sm text-ink">{label}</span> : null}
      <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-2">
        <div className={cn("h-full rounded-full", FILL[tone])} style={{ width: `${pct}%` }} />
      </div>
      {valueLabel ? (
        <span className="w-24 shrink-0 text-right text-xs text-ink-muted tabular-nums">
          {valueLabel}
        </span>
      ) : null}
    </div>
  );
}
