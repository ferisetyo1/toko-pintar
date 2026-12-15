import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "./cn";
import { Icon } from "./icon";

export type PageHeaderProps = {
  title: string;
  subtitle?: string;
  back?: string;
  backLabel?: string;
  actions?: ReactNode;
  className?: string;
};

/** Page h1 row — 56px, title left, actions right, no border (the table provides it). */
export function PageHeader({
  title,
  subtitle,
  back,
  backLabel = "Kembali",
  actions,
  className,
}: PageHeaderProps) {
  return (
    <div className={cn("flex flex-wrap items-start gap-3 pb-5", className)}>
      {back ? (
        <Link
          href={back}
          aria-label={backLabel}
          className="mt-1 inline-flex items-center gap-1 rounded-sm text-sm text-ink-muted hover:text-ink"
        >
          <Icon name="chevron-left" size={16} />
        </Link>
      ) : null}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl font-semibold text-ink">{title}</h1>
        {subtitle ? <p className="mt-0.5 truncate text-base text-ink-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}
