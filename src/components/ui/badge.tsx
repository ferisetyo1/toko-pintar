import type { ReactNode } from "react";
import { cn } from "./cn";

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info" | "primary";

const TONE: Record<BadgeTone, string> = {
  neutral: "bg-surface-2 text-ink-muted",
  success: "bg-success-soft text-success-ink",
  warning: "bg-warning-soft text-warning-ink",
  danger: "bg-danger-soft text-danger-ink",
  info: "bg-info-soft text-info-ink",
  primary: "bg-primary-soft text-primary-ink",
};

export type BadgeProps = {
  tone?: BadgeTone;
  size?: 18 | 20;
  dot?: boolean;
  className?: string;
  children: ReactNode;
};

export function Badge({ tone = "neutral", size = 18, dot = false, className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-1.5 font-medium whitespace-nowrap",
        size === 20 ? "h-5 text-xs" : "h-[18px] text-2xs tracking-[0.04em]",
        TONE[tone],
        className,
      )}
    >
      {dot ? <span className="size-1.5 rounded-full bg-current" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

/** Status pills in tables. `VOID` and `Lunas` are the only uppercase variants. */
export const StatusPill = Badge;
