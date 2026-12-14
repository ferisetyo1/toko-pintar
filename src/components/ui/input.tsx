import type { InputHTMLAttributes, Ref } from "react";
import { cn } from "./cn";

const HEIGHT = {
  32: "h-8",
  40: "h-10",
  44: "h-11",
} as const;

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  size?: keyof typeof HEIGHT;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  invalid?: boolean;
  mono?: boolean;
  numeric?: boolean;
  ref?: Ref<HTMLInputElement>;
};

export function Input({
  size = 32,
  prefix,
  suffix,
  invalid = false,
  mono = false,
  numeric = false,
  disabled = false,
  readOnly = false,
  className,
  ...rest
}: InputProps) {
  const control = (
    <input
      {...rest}
      disabled={disabled}
      readOnly={readOnly}
      aria-invalid={invalid || undefined}
      inputMode={numeric ? "numeric" : rest.inputMode}
      className={cn(
        "w-full rounded-sm border bg-surface px-2 text-sm text-ink transition-colors duration-[120ms] ease-out",
        "placeholder:text-ink-subtle hover:border-border-strong focus:border-primary focus-visible:outline-2",
        "read-only:bg-surface-2 disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-ink-subtle",
        HEIGHT[size],
        mono && "font-mono text-xs",
        numeric && "tabular-nums",
        invalid ? "border-danger" : "border-border",
        prefix ? "pl-7" : null,
        suffix ? "pr-7" : null,
        className,
      )}
    />
  );

  if (!prefix && !suffix) return control;

  return (
    <div className="relative flex items-center">
      {prefix ? (
        <span className="pointer-events-none absolute left-2 flex items-center text-sm text-ink-muted">
          {prefix}
        </span>
      ) : null}
      {control}
      {suffix ? (
        <span className="absolute right-2 flex items-center text-sm text-ink-muted">{suffix}</span>
      ) : null}
    </div>
  );
}
