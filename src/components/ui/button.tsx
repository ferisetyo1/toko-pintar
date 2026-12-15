import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";
import { Spinner } from "./spinner";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "dangerGhost";

const VARIANT: Record<ButtonVariant, string> = {
  primary:
    "border border-primary bg-primary text-ink-inverse hover:border-primary-hover hover:bg-primary-hover",
  secondary:
    "border border-border bg-surface text-ink hover:border-border-strong hover:bg-surface-2",
  ghost:
    "border border-transparent bg-transparent text-ink hover:bg-surface-2",
  danger:
    "border border-danger bg-danger text-ink-inverse hover:border-danger-ink hover:bg-danger-ink",
  dangerGhost:
    "border border-border bg-surface text-danger-ink hover:border-danger hover:bg-danger-soft",
};

const SIZE = {
  sm: "h-7 px-2.5 text-xs",
  md: "h-8 px-3 text-sm",
  lg: "h-9 px-4 text-sm",
} as const;

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: keyof typeof SIZE;
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
  loading?: boolean;
  full?: boolean;
};

export function Button({
  variant = "secondary",
  size = "md",
  iconLeft,
  iconRight,
  loading = false,
  full = false,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1 rounded-[10px] font-medium transition-colors duration-[120ms] ease-out",
        "disabled:cursor-not-allowed disabled:opacity-45",
        VARIANT[variant],
        SIZE[size],
        full && "w-full",
        loading && "cursor-progress",
        className,
      )}
    >
      {loading ? <Spinner /> : iconLeft}
      {children}
      {!loading && iconRight}
    </button>
  );
}
