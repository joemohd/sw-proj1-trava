import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

type TagVariant = "default" | "muted" | "accent" | "ink";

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
