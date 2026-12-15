import type { ReactNode } from "react";
import { cn } from "./cn";

const PAD = { 0: "", 12: "p-3", 16: "p-4", 20: "p-5" } as const;

export type CardProps = {
  title?: ReactNode;
  action?: ReactNode;
  padded?: keyof typeof PAD;
  dense?: boolean;
  interactive?: boolean;
  selected?: boolean;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
};

/** Panel: 1px border, radius 10, surface, no shadow (design §2.7). */
export function Card({
  title,
  action,
  padded = 20,
  dense = false,
  interactive = false,
  selected = false,
  className,
  bodyClassName,
  children,
}: CardProps) {
  return (
    <section
      className={cn(
        "min-w-0 rounded-md border bg-surface shadow-[0_1px_2px_rgb(17_24_39/0.04)]",
        selected ? "border-primary ring-1 ring-primary" : "border-border",
        interactive && "transition-colors duration-[120ms] ease-out hover:border-border-strong",
        className,
      )}
    >
      {title !== undefined || action !== undefined ? (
        <header
          className={cn(
            "flex items-center justify-between gap-3 border-b border-border-subtle px-5",
            dense ? "h-8" : "h-10",
          )}
        >
          <h2 className="truncate text-sm font-semibold text-ink">{title}</h2>
          {action ? <div className="flex shrink-0 items-center gap-1">{action}</div> : null}
        </header>
      ) : null}
      <div className={cn(PAD[padded], bodyClassName)}>{children}</div>
    </section>
  );
}

/** Alias — the design uses "Card" and "Panel" interchangeably. */
export const Panel = Card;
