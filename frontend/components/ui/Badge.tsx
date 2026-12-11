import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone = "success" | "warning" | "error" | "accent" | "neutral";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  /** Shows the crisp square dot signifier so status never relies on colour alone. */
  dot?: boolean;
  children: ReactNode;
}

const TONE_CLASS: Record<BadgeTone, string> = {
  success: "badge-success",
  warning: "badge-warning",
  error: "badge-error",
  accent: "badge-accent",
  neutral: "badge-neutral",
};

/**
 * Operational status badge (Confirmed, Pending, Cancelled, 10m Hold).
 * Use `Tag` for static attributes like cabin class or system roles.
 */
export function Badge({
  tone = "accent",
  dot = true,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span className={cn("badge", TONE_CLASS[tone], className)} {...props}>
      {dot && <span className="badge-dot" aria-hidden="true" />}
      {children}
    </span>
  );
}
