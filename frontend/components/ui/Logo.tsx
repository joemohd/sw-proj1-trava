import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export interface LogoMarkProps extends HTMLAttributes<HTMLSpanElement> {
  size?: number | string;
}

/**
 * Trava bird-and-wave geometric brand emblem rendered from `public/images/logo.svg`.
 * Inherits colour via `currentColor`.
 */
export function LogoMark({ size = 32, className, style, ...props }: LogoMarkProps) {
  const url = 'url("/images/logo.svg")';
  return (
    <span
      aria-hidden="true"
      className={cn("ui-icon block shrink-0", className)}
      style={{
        inlineSize: size,
        aspectRatio: "120 / 82",
        WebkitMaskImage: url,
        maskImage: url,
        ...style,
      }}
      {...props}
    />
  );
}

export interface WordmarkProps {
  showMark?: boolean;
  markSize?: number | string;
  className?: string;
}

/**
 * Trava editorial wordmark ("trava" in Betania Patmos) with optional bird emblem.
 */
export function Wordmark({ showMark = false, markSize = 28, className }: WordmarkProps) {
  return (
    <span className={cn("app-wordmark", className)}>
      {showMark && <LogoMark size={markSize} />}
      <span>trava</span>
    </span>
  );
}
