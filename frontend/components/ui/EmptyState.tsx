import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  mark?: ReactNode;
  title: ReactNode;
  as?: "h1" | "h2" | "h3" | "h4";
  description?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({
  mark = "—",
  title,
  as = "h3",
  description,
  action,
  className,
  ...props
}: EmptyStateProps) {
  const HeadingTag = as;
  return (
    <div className={cn("empty-state", className)} {...props}>
      {mark && (
        <div className="empty-state-mark" aria-hidden="true">
          {mark}
        </div>
      )}
      <HeadingTag className="empty-state-title">{title}</HeadingTag>
      {description && <p className="empty-state-copy">{description}</p>}
      {action}
    </div>
  );
}
