import { formatRupiah } from "@/lib/money";
import { cn } from "./cn";

const SIZE = {
  12: "text-xs",
  13: "text-sm",
  14: "text-base",
  16: "text-md",
  20: "text-lg",
  28: "text-xl",
  34: "text-2xl",
} as const;

const TONE = {
  default: "text-ink",
  muted: "text-ink",
  positive: "text-success-ink",
  negative: "text-danger-ink",
  strike: "text-ink line-through",
} as const;

export type MoneyProps = {
  value: number | string | bigint | null;
  size?: keyof typeof SIZE;
  tone?: keyof typeof TONE;
  /** Prefix a "+" on positive amounts (kembalian, delta). */
  signed?: boolean;
  loading?: boolean;
  className?: string;
};

/**
 * Money rule (design §9.4): digits are `ink` / `success-ink` / `danger-ink` only.
 * `muted` and `strike` keep the tone prop for compatibility but stay `ink`, so no
 * amount ever drops below 7:1; `strike` carries the void signal in line-through.
 * Negatives always render "-Rp 12.500"; `Rp` sits at 0.85em in ink-muted.
 */
export function Money({
  value,
  size = 13,
  tone = "default",
  signed = false,
  loading = false,
  className,
}: MoneyProps) {
  if (loading) {
    return (
      <span
        className={cn("inline-block h-[1em] w-[72px] animate-pulse rounded-sm bg-surface-3", className)}
        aria-hidden="true"
      />
    );
  }

  const n = Number(value ?? 0);
  const negative = n < 0;
  const abs = Math.abs(n);
  const digits = formatRupiah(abs).replace(/^Rp\s*/, "");
  const effectiveTone = negative && tone === "default" ? "negative" : tone;
  const sign = negative ? "-" : signed && n > 0 ? "+" : "";

  return (
    <span
      className={cn("font-medium whitespace-nowrap tabular-nums", SIZE[size], TONE[effectiveTone], className)}
    >
      {sign}
      <span className="mr-0.5 text-[0.85em] font-normal text-ink-muted">Rp</span>
      {digits}
    </span>
  );
}
