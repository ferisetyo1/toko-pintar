import Link from "next/link";
import { cn } from "./cn";

export type NavItemProps = {
  href: string;
  label: string;
  active: boolean;
  badge?: string | number;
  badgeTone?: "neutral" | "warning";
  collapsed?: boolean;
  className?: string;
};

/** One sidebar row: 40px, radius 10, text only; active = primary-soft + indigo text. */
export function NavItem({
  href,
  label,
  active,
  badge,
  badgeTone = "neutral",
  collapsed = false,
  className,
}: NavItemProps) {
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        aria-label={collapsed ? label : undefined}
        className={cn(
          "group relative flex h-10 items-center gap-2 rounded-[10px] text-md text-ink-muted transition-colors duration-[120ms] ease-out hover:bg-surface-2 hover:text-ink",
          collapsed ? "justify-center px-0" : "px-3",
          active && "bg-primary-soft font-medium text-primary-ink hover:bg-primary-soft",
          className,
        )}
      >
        {collapsed ? <span aria-hidden="true">{label.charAt(0)}</span> : <span className="min-w-0 flex-1 truncate">{label}</span>}
        {badge !== undefined ? (
          <span
            className={cn(
              "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-2xs tabular-nums",
              badgeTone === "warning" ? "bg-warning-soft text-warning-ink" : "bg-surface-2 text-ink-subtle",
              active && "bg-white/70 text-primary-ink",
            )}
          >
            {badge}
          </span>
        ) : null}
        {collapsed ? (
          <span
            role="tooltip"
            className="pointer-events-none absolute top-1/2 left-full z-50 ml-2 hidden -translate-y-1/2 rounded-sm bg-ink px-2 py-1 text-2xs whitespace-nowrap text-ink-inverse opacity-0 shadow-popover transition-opacity delay-200 duration-[120ms] group-hover:block group-focus-visible:block group-focus-visible:opacity-100"
          >
            {label}
          </span>
        ) : null}
      </Link>
    </li>
  );
}
