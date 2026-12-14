"use client";

import { cn } from "./cn";

export type KeypadProps = {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  onEnter: () => void;
  disabled?: boolean;
  className?: string;
};

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

/** 3×4 keypad, 44px keys, rendered only on coarse pointers (design §6.1). */
export function Keypad({ onDigit, onBackspace, onClear, onEnter, disabled = false, className }: KeypadProps) {
  const key =
    "inline-flex h-11 items-center justify-center rounded-full border border-border bg-surface text-md font-medium text-ink transition-colors duration-[120ms] ease-out hover:bg-surface-2 active:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-45";

  return (
    <div className={cn("grid grid-cols-3 gap-1.5", className)} role="group" aria-label="Keypad PIN">
      {DIGITS.map((d) => (
        <button
          key={d}
          type="button"
          className={key}
          disabled={disabled}
          onClick={() => onDigit(d)}
          aria-label={`Angka ${d}`}
        >
          {d}
        </button>
      ))}
      <button
        type="button"
        className={cn(key, "text-xs text-ink-muted")}
        disabled={disabled}
        onClick={onClear}
        aria-label="Hapus semua"
      >
        Hapus
      </button>
      <button
        type="button"
        className={key}
        disabled={disabled}
        onClick={() => onDigit("0")}
        aria-label="Angka 0"
      >
        0
      </button>
      <button
        type="button"
        className={cn(key, "text-sm")}
        disabled={disabled}
        onClick={onBackspace}
        aria-label="Hapus satu digit"
      >
        ⌫
      </button>
      <button
        type="button"
        className="col-span-3 inline-flex h-11 items-center justify-center gap-1 rounded-full bg-primary text-md font-semibold text-ink-inverse transition-colors duration-[120ms] ease-out hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-45"
        disabled={disabled}
        onClick={onEnter}
      >
        Masuk
      </button>
    </div>
  );
}
