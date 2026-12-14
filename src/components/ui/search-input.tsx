"use client";

import type { ChangeEvent, Ref } from "react";
import { cn } from "./cn";
import { Icon } from "./icon";

export type SearchInputProps = {
  value: string;
  onChange: (value: string, event?: ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  /** e.g. "/" — renders a keycap hint inside the field. */
  shortcutHint?: string;
  clearable?: boolean;
  autoFocus?: boolean;
  size?: 32 | 40;
  disabled?: boolean;
  "aria-label"?: string;
  className?: string;
  ref?: Ref<HTMLInputElement>;
};

export function SearchInput({
  value,
  onChange,
  placeholder = "Cari…",
  shortcutHint,
  clearable = true,
  autoFocus = false,
  size = 32,
  disabled = false,
  className,
  ref,
  ...rest
}: SearchInputProps) {
  const hasValue = value.length > 0;

  return (
    <div className={cn("relative flex min-w-0 items-center", className)}>
      <Icon
        name="search"
        size={14}
        className="pointer-events-none absolute left-2 text-ink-muted"
      />
      <input
        {...rest}
        ref={ref}
        type="search"
        value={value}
        autoFocus={autoFocus}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value, e)}
        className={cn(
          "w-full rounded-sm border border-border bg-surface pr-2 pl-7 text-sm text-ink transition-colors duration-[120ms] ease-out",
          "placeholder:text-ink-subtle hover:border-border-strong focus:border-primary",
          "[&::-webkit-search-cancel-button]:appearance-none",
          hasValue && clearable && shortcutHint ? "pr-16" : hasValue && clearable ? "pr-7" : "pr-2",
          size === 40 ? "h-10" : "h-8",
          disabled && "cursor-not-allowed bg-surface-2 text-ink-subtle",
        )}
      />
      {hasValue && clearable ? (
        <button
          type="button"
          aria-label="Bersihkan pencarian"
          className="absolute right-1 inline-flex size-6 items-center justify-center rounded-sm text-ink-muted hover:bg-surface-2 hover:text-ink"
          onClick={() => onChange("")}
        >
          <Icon name="x" size={14} />
        </button>
      ) : shortcutHint ? (
        <kbd className="pointer-events-none absolute right-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-sm bg-surface-2 px-1 font-sans text-2xs text-ink-subtle">
          {shortcutHint}
        </kbd>
      ) : null}
    </div>
  );
}
