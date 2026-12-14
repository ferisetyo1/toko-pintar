import { cn } from "./cn";

export type SparklineProps = {
  data: number[];
  width?: number;
  height?: number;
  tone?: "primary" | "success";
  ariaLabel: string;
  className?: string;
};

const TONE = { primary: "var(--color-primary)", success: "var(--color-success)" } as const;

export function Sparkline({
  data,
  width = 120,
  height = 28,
  tone = "primary",
  ariaLabel,
  className,
}: SparklineProps) {
  const flat = data.length === 0 || data.every((v) => v === 0);
  const max = Math.max(1, ...data);
  const step = data.length > 1 ? width / (data.length - 1) : width;
  const pad = 3;
  const usable = height - pad * 2;

  const points = data
    .map((v, i) => `${(i * step).toFixed(1)},${(height - pad - (v / max) * usable).toFixed(1)}`)
    .join(" ");
  const last = data.length - 1;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={ariaLabel}
      className={cn("overflow-visible", className)}
    >
      {flat ? (
        <line
          x1={0}
          y1={height - pad}
          x2={width}
          y2={height - pad}
          stroke="var(--color-border-strong)"
          strokeWidth={1.5}
          strokeDasharray="3 3"
        />
      ) : (
        <>
          <polyline
            points={points}
            fill="none"
            stroke={TONE[tone]}
            strokeWidth={1.5}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <circle
            cx={(last * step).toFixed(1)}
            cy={(height - pad - (data[last] / max) * usable).toFixed(1)}
            r={2}
            fill={TONE[tone]}
          />
        </>
      )}
    </svg>
  );
}
