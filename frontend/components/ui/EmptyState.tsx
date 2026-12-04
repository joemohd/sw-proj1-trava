import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  /** Editorial mark above the heading (defaults to "—"). */
  mark?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Calm next-step action (e.g. a primary `Button` or `ButtonLink`). */
  action?: ReactNode;
}

/**
 * Calm empty state panel — always pair with a constructive next action rather than a dead-end.
 */
export function EmptyState({
  mark = "—",
  title,
  description,
  action,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div className={cn("empty-state", className)} {...props}>
      {mark && (
        <div className="empty-state-mark" aria-hidden="true">
          {mark}
        </div>
      )}
      <h4 className="empty-state-title">{title}</h4>
      {description && <p className="empty-state-copy">{description}</p>}
      {action}
    </div>
  );
}
