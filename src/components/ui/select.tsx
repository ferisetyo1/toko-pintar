import type { SelectHTMLAttributes } from "react";
import { cn } from "./cn";
import { Icon } from "./icon";

const HEIGHT = { 32: "h-8", 40: "h-9", 44: "h-11" } as const;

export type SelectOption = { value: string; label: string };

export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> & {
  options: SelectOption[];
  size?: keyof typeof HEIGHT;
  placeholder?: string;
  invalid?: boolean;
};

export function Select({
  options,
  size = 32,
  placeholder,
  invalid = false,
  className,
  ...rest
}: SelectProps) {
  return (
    <div className="relative flex items-center">
      <select
        {...rest}
        aria-invalid={invalid || undefined}
        className={cn(
          "w-full appearance-none rounded-[10px] border bg-surface pr-8 pl-3 text-sm text-ink transition-colors duration-[120ms] ease-out",
          "hover:border-border-strong focus:border-primary disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-ink-subtle",
          invalid ? "border-danger" : "border-border",
          rest.value === "" || rest.value === undefined ? "text-ink-subtle" : "text-ink",
          HEIGHT[size],
          className,
        )}
      >
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map((o) => (
          <option key={o.value} value={o.value} className="text-ink">
            {o.label}
          </option>
        ))}
      </select>
      <Icon
        name="chevron-down"
        size={14}
        className="pointer-events-none absolute right-2 text-ink-muted"
      />
    </div>
  );
}
