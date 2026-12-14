import type { ReactNode } from "react";
import { cn } from "./cn";
import { Icon, type IconName } from "./icon";

export type EmptyStateProps = {
  icon?: IconName;
  title: string;
  hint?: string;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
};

export function EmptyState({ icon = "package", title, hint, action, compact = false, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-1 px-4 text-center",
        compact ? "py-6" : "py-12",
        className,
      )}
    >
      <Icon name={icon} size={20} className="mb-1 text-ink-subtle" />
      <p className="text-md font-semibold text-ink">{title}</p>
      {hint ? <p className="max-w-xs text-base text-ink-muted">{hint}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
