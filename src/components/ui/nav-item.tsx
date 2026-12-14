import Link from "next/link";
import { cn } from "./cn";
import { Icon, type IconName } from "./icon";

export type NavItemProps = {
  href: string;
  label: string;
  icon: IconName;
  active: boolean;
  badge?: string | number;
  badgeDot?: boolean;
  collapsed?: boolean;
  className?: string;
};

/** One sidebar row: 34px, 16px icon, active = primary-soft + 2px left bar. */
export function NavItem({
  href,
  label,
  icon,
  active,
  badge,
  badgeDot = false,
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
          "group relative flex h-[34px] items-center gap-2 rounded-sm text-sm text-ink transition-colors duration-[120ms] ease-out hover:bg-surface-2",
          collapsed ? "justify-center px-0" : "px-2",
          active && "bg-primary-soft font-medium text-primary-ink hover:bg-primary-soft",
          className,
        )}
      >
        {active ? (
          <span className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-primary" aria-hidden="true" />
        ) : null}
        <Icon name={icon} size={16} className="shrink-0" />
        {collapsed ? null : <span className="min-w-0 flex-1 truncate">{label}</span>}
        {badge !== undefined ? (
          <span
            className={cn(
              "min-w-5 rounded-full px-1 text-center text-2xs tabular-nums",
              badgeDot ? "text-warning-ink" : "text-ink-muted",
              active && "text-primary-ink",
            )}
          >
            {badge}
          </span>
        ) : null}
        {badgeDot ? (
          <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
        ) : null}
        {collapsed ? (
          <span
            role="tooltip"
            className="pointer-events-none absolute top-1/2 left-full z-50 ml-2 hidden -translate-y-1/2 rounded-sm bg-ink px-2 py-1 text-2xs whitespace-nowrap text-ink-inverse opacity-0 shadow-popover transition-opacity delay-200 duration-[120ms] group-hover:block group-hover:opacity-100 group-focus-visible:block group-focus-visible:opacity-100"
          >
            {label}
          </span>
        ) : null}
      </Link>
    </li>
  );
}
