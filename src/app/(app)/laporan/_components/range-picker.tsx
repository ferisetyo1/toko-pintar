import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/components/ui/cn";
import {
  RANGE_CHIPS,
  laporanHref,
  type ResolvedRange,
  type SortProduk,
} from "./range";

/**
 * Preset chips are links (no client JS, the URL is the state) plus one GET form
 * for `Kustom`. A rejected range keeps the typed dates and shows the reason.
 */
export function RangePicker({
  range,
  sort,
  from,
  to,
}: {
  range: ResolvedRange;
  sort: SortProduk;
  from: string;
  to: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Rentang laporan" className="flex flex-wrap items-center gap-1.5">
          {RANGE_CHIPS.map((chip) => {
            const active = chip.key === range.key;
            return (
              <Link
                key={chip.key}
                href={laporanHref({
                  range: chip.key,
                  from: range.from,
                  to: range.to,
                  sort,
                })}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "inline-flex h-7 items-center rounded-sm border px-2.5 text-sm whitespace-nowrap transition-colors duration-[120ms] ease-out",
                  active
                    ? "border-primary-soft bg-primary-soft font-medium text-primary-ink"
                    : "border-border bg-surface text-ink hover:border-border-strong hover:bg-surface-2",
                )}
              >
                {chip.label}
              </Link>
            );
          })}
        </div>

        <form action="/laporan" method="get" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="range" value="kustom" />
          <input type="hidden" name="sort" value={sort} />
          <div className="flex flex-col gap-0.5">
            <label htmlFor="laporan-dari" className="text-2xs text-ink-muted">
              Dari
            </label>
            <Input
              id="laporan-dari"
              name="from"
              type="date"
              defaultValue={from}
              required
              className="w-[136px]"
              invalid={Boolean(range.error)}
            />
          </div>
          <div className="flex flex-col gap-0.5">
            <label htmlFor="laporan-sampai" className="text-2xs text-ink-muted">
              Sampai
            </label>
            <Input
              id="laporan-sampai"
              name="to"
              type="date"
              defaultValue={to}
              required
              className="w-[136px]"
              invalid={Boolean(range.error)}
            />
          </div>
          <Button type="submit" size="md">
            Terapkan
          </Button>
        </form>
      </div>

      {range.error ? (
        <p role="alert" className="text-xs text-danger-ink">
          {range.error}
        </p>
      ) : null}
    </div>
  );
}
