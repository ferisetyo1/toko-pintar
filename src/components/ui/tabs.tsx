"use client";

import { useRef } from "react";
import { cn } from "./cn";

export type TabItem = { value: string; label: string; count?: number; disabled?: boolean };

export type TabsProps = {
  items: TabItem[];
  value: string;
  onChange: (value: string) => void;
  variant?: "underline" | "chip";
  scroll?: boolean;
  label?: string;
  /** Set when a `#panel-<value>` element really exists (settings). */
  panels?: boolean;
  className?: string;
};

/**
 * One component, two skins: underline tabs and category chips. With `panels` it
 * is a real tablist (a #panel-<value> exists); without one it is a radio group,
 * because a tab that reveals no panel lies to a screen reader (design §9).
 */
export function Tabs({
  items,
  value,
  onChange,
  variant = "underline",
  scroll = false,
  label = "Tab",
  panels = false,
  className,
}: TabsProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function move(e: React.KeyboardEvent, index: number) {
    const enabled = items.map((it, i) => (it.disabled ? -1 : i)).filter((i) => i >= 0);
    if (enabled.length === 0) return;
    const current = enabled.indexOf(index);
    let next = current;
    if (e.key === "ArrowRight") next = (current + 1) % enabled.length;
    else if (e.key === "ArrowLeft") next = (current - 1 + enabled.length) % enabled.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = enabled.length - 1;
    else return;
    e.preventDefault();
    const target = enabled[next];
    refs.current[target]?.focus();
    onChange(items[target].value);
  }

  return (
    <div
      role={panels ? "tablist" : "radiogroup"}
      aria-label={label}
      className={cn(
        "flex items-center gap-1.5",
        scroll && "overflow-x-auto pb-1 [scrollbar-width:none]",
        className,
      )}
    >
      {items.map((item, i) => {
        const selected = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role={panels ? "tab" : "radio"}
            type="button"
            aria-selected={panels ? selected : undefined}
            aria-checked={panels ? undefined : selected}
            aria-controls={panels && selected ? `panel-${item.value}` : undefined}
            tabIndex={selected ? 0 : -1}
            disabled={item.disabled}
            onClick={() => onChange(item.value)}
            onKeyDown={(e) => move(e, i)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1 text-sm whitespace-nowrap transition-colors duration-[120ms] ease-out disabled:cursor-not-allowed disabled:opacity-45",
              variant === "underline"
                ? cn(
                    "h-8 border-b-2 px-1",
                    selected
                      ? "border-primary font-medium text-primary-ink"
                      : "border-transparent text-ink-muted hover:text-ink",
                  )
                : cn(
                    "h-9 rounded-full border px-4 text-base [@media(pointer:coarse)]:h-11",
                    selected
                      ? "border-primary bg-primary font-medium text-ink-inverse hover:bg-primary-hover"
                      : "border-border bg-surface text-ink hover:border-border-strong hover:bg-surface-2",
                  ),
            )}
          >
            {item.label}
            {typeof item.count === "number" ? (
              <span className={cn("text-2xs tabular-nums", selected ? "text-ink-inverse/80" : "text-ink-subtle")}>
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Category chips are the same control with the chip skin. */
export function CategoryChips(
  props: Omit<TabsProps, "variant"> & { "aria-label"?: string },
) {
  return <Tabs {...props} variant="chip" scroll label={props["aria-label"] ?? "Kategori"} />;
}
