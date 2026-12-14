import { cn } from "./cn";

export type SkeletonProps = {
  variant?: "text" | "row" | "card" | "tile" | "stat" | "chart";
  count?: number;
  width?: string | number;
  className?: string;
};

const BASE = "animate-pulse rounded-sm bg-surface-3";

export function Skeleton({ variant = "text", count = 1, width, className }: SkeletonProps) {
  const items = Array.from({ length: count }, (_, i) => {
    const style = width ? { width: typeof width === "number" ? `${width}px` : width } : undefined;

    switch (variant) {
      case "row":
        return <div key={i} className={cn(BASE, "h-[34px] w-full rounded-none")} style={style} />;
      case "card":
        return <div key={i} className={cn(BASE, "h-24 w-full rounded-md")} style={style} />;
      case "tile":
        return <div key={i} className={cn(BASE, "h-14 w-full rounded-md")} style={style} />;
      case "stat":
        return <div key={i} className={cn(BASE, "h-18 w-full rounded-md")} style={style} />;
      case "chart":
        return <div key={i} className={cn(BASE, "h-24 w-full rounded-md")} style={style} />;
      default:
        return <div key={i} className={cn(BASE, "h-3 w-full")} style={style} />;
    }
  });

  return (
    <div className={cn("flex flex-col gap-2", className)} aria-hidden="true">
      {items}
    </div>
  );
}
