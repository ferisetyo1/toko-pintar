import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";
import { Icon, type IconName } from "./icon";

const SIZE = {
  24: "size-6",
  28: "size-7",
  32: "size-8",
  44: "size-11",
} as const;

const VARIANT = {
  ghost: "border border-transparent text-ink hover:bg-surface-2",
  outline: "border border-border bg-surface text-ink hover:border-border-strong hover:bg-surface-2",
  danger: "border border-border bg-surface text-danger-ink hover:border-danger hover:bg-danger-soft",
} as const;

export type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconName;
  /** Required: the icon-only button has no text label. */
  label: string;
  size?: keyof typeof SIZE;
  variant?: keyof typeof VARIANT;
  pressed?: boolean;
  badge?: boolean;
};

export function IconButton({
  icon,
  label,
  size = 28,
  variant = "ghost",
  pressed,
  badge = false,
  className,
  type = "button",
  ...rest
}: IconButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      aria-label={label}
      aria-pressed={pressed}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-sm transition-colors duration-[120ms] ease-out",
        "disabled:cursor-not-allowed disabled:opacity-45",
        VARIANT[variant],
        SIZE[size],
        pressed && "border-primary-soft bg-primary-soft text-primary-ink",
        className,
      )}
    >
      <Icon name={icon} size={size >= 44 ? 20 : 16} />
      {badge ? (
        <span className="absolute top-1 right-1 size-1.5 rounded-full bg-danger" aria-hidden="true" />
      ) : null}
    </button>
  );
}
