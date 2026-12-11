import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

interface KpiItem {
  label: string;
  value: ReactNode;
  delta?: ReactNode;
  deltaTone?: "positive" | "negative" | "neutral";
}

export interface KpiDeckProps extends HTMLAttributes<HTMLDivElement> {
  items: KpiItem[];
  ariaLabel?: string;
}

const DELTA_TONE_CLASS = {
  positive: "is-positive",
  negative: "is-negative",
  neutral: "is-neutral",
} as const;

/**
 * Open editorial KPI deck separated by whitespace and hairline rules (no boxed cages).
 */
export function KpiDeck({
  items,
  ariaLabel = "Key performance indicators",
  className,
  ...props
}: KpiDeckProps) {
  return (
    <div
      className={cn("kpi-deck", className)}
      role={ariaLabel ? "region" : undefined}
      aria-label={ariaLabel}
      {...props}
    >
      {items.map((item) => (
        <article key={item.label} className="kpi-module">
          <span className="kpi-label">{item.label}</span>
          <div className="kpi-value">{item.value}</div>
          {item.delta && (
            <span
              className={cn(
                "kpi-delta",
                DELTA_TONE_CLASS[item.deltaTone ?? "neutral"],
              )}
            >
              {item.delta}
            </span>
          )}
        </article>
      ))}
    </div>
  );
}
