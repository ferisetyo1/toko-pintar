import type { ReactNode } from "react";
import { cn } from "./cn";

export type ToolbarProps = {
  children: ReactNode;
  className?: string;
};

/** One 40px flex row; wraps at ≤1100px (design §6.4). */
export function Toolbar({ children, className }: ToolbarProps) {
  return (
    <div
      className={cn(
        "flex min-h-10 flex-wrap items-center gap-2 [@media(min-width:1100px)]:flex-nowrap",
        className,
      )}
    >
      {children}
    </div>
  );
}
