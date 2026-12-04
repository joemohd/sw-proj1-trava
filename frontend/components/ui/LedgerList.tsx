import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface LedgerRow {
  label: ReactNode;
  value: ReactNode;
  /** `deduction` tints the value in success green; `total` adds the top rule and bold emphasis. */
  tone?: "default" | "deduction" | "total";
}

export interface LedgerListProps extends HTMLAttributes<HTMLDListElement> {
  rows: LedgerRow[];
}

/**
 * Semantic `<dl>` ledger for sequential financial arithmetic
 * (Subtotal -> Deduction -> Taxes -> Grand Total) and structured metadata summaries.
 */
export function LedgerList({ rows, className, ...props }: LedgerListProps) {
  return (
    <dl className={cn("finance-math", className)} {...props}>
      {rows.map((row, index) => (
        <div
          key={index}
          className={cn(
            "math-row",
            row.tone === "deduction" && "is-deduction",
            row.tone === "total" && "is-grand-total",
          )}
        >
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
