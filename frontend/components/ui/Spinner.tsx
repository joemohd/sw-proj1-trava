import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type SpinnerProps = HTMLAttributes<HTMLSpanElement>;

/**
 * Editorial inline loading spinner inheriting `currentColor`.
 */
export function Spinner({ className, ...props }: SpinnerProps) {
  return (
    <span
      className={cn("btn-spinner", className)}
      aria-hidden="true"
      {...props}
    />
  );
}
