import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone = "success" | "warning" | "error" | "accent" | "neutral";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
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
