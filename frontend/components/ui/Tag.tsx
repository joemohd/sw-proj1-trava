import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type TagVariant = "default" | "muted" | "accent" | "ink";

export interface TagProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: TagVariant;
  children: ReactNode;
}

const VARIANT_CLASS: Record<TagVariant, string> = {
  default: "",
  muted: "tag-muted",
  accent: "tag-accent",
  ink: "tag-ink",
};

/**
 * Static metadata & role tag (Cabin class, Policies, System Roles).
 * Use `Badge` for dynamic operational status.
 */
export function Tag({
  variant = "default",
  className,
  children,
  ...props
}: TagProps) {
  return (
    <span className={cn("tag", VARIANT_CLASS[variant], className)} {...props}>
      {children}
    </span>
  );
}
