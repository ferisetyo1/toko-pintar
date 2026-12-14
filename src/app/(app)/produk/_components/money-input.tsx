"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Input } from "@/components/ui/input";
import { formatRupiah } from "@/lib/money";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "prefix" | "size"> & {
  /** Digits only, e.g. `"12500"`. */
  value: string;
  onChange: (digits: string) => void;
  size?: 32 | 40 | 44;
  invalid?: boolean;
};

/**
 * Rupiah field: digits while focused, thousands dots on blur (design §6.8).
 * Never `type=number` — no spinners, no locale surprises.
 */
export function MoneyInput({ value, onChange, invalid, ...rest }: Props) {
  const [focused, setFocused] = useState(false);
  const display =
    focused || value === "" ? value : formatRupiah(Number(value)).replace(/^Rp\s*/, "");

  return (
    <Input
      {...rest}
      prefix="Rp"
      numeric
      invalid={invalid}
      value={display}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
    />
  );
}
