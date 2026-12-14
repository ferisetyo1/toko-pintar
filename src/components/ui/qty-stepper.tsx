"use client";

import { cn } from "./cn";
import { IconButton } from "./icon-button";

export type QtyStepperProps = {
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
  size?: 24 | 32;
  /** At min, the minus button becomes a trash icon that removes the line. */
  removeAtMin?: boolean;
  onRemove?: () => void;
  disabled?: boolean;
  label?: string;
};

export function QtyStepper({
  value,
  min = 1,
  max,
  onChange,
  size = 24,
  removeAtMin = false,
  onRemove,
  disabled = false,
  label = "qty",
}: QtyStepperProps) {
  const atMin = value <= min;
  const atMax = max !== undefined && value >= max;

  return (
    <div className="inline-flex items-center gap-0.5" role="group" aria-label={`Ubah ${label}`}>
      <IconButton
        icon={atMin && removeAtMin ? "trash" : "minus"}
        label={atMin && removeAtMin ? `Hapus ${label}` : `Kurangi ${label}`}
        size={size}
        variant={atMin && removeAtMin ? "danger" : "outline"}
        className="[@media(pointer:coarse)]:size-11"
        disabled={disabled || (atMin && !removeAtMin)}
        onClick={() => {
          if (atMin) {
            if (removeAtMin) onRemove?.();
            return;
          }
          onChange(value - 1);
        }}
      />
      <span
        className={cn(
          "text-center text-sm font-medium text-ink tabular-nums",
          size === 32 ? "min-w-9" : "min-w-7",
        )}
      >
        {value}
      </span>
      <IconButton
        icon="plus"
        label={`Tambah ${label}`}
        size={size}
        variant="outline"
        className="[@media(pointer:coarse)]:size-11"
        disabled={disabled || atMax}
        onClick={() => onChange(value + 1)}
      />
    </div>
  );
}
