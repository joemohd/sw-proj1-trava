import type { SVGProps } from "react";
import { cn } from "@/lib/cn";

export interface LogoMarkProps extends SVGProps<SVGSVGElement> {
  size?: number | string;
}

/**
 * Trava bird-and-wave geometric brand emblem from docs/ui-design/logo.svg.
 * Inherits colour via `currentColor`.
 */
export function LogoMark({ size = 32, className, style, ...props }: LogoMarkProps) {
  return (
    <svg
      viewBox="0 0 120 82"
      aria-hidden="true"
      className={cn("block shrink-0", className)}
      style={{ inlineSize: size, blockSize: "auto", ...style }}
      {...props}
    >
      <path
        fill="currentColor"
        d="M2 10C18 11 32 23 44 43C51 54 57 57 60 57C63 57 69 54 76 43C88 23 102 11 118 10C103 -3 82 0 68 20L60 32L52 20C38 0 17 -3 2 10Z"
      />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="5.5"
        strokeLinecap="round"
        d="M4 75C12 69 19 69 27 75C35 81 42 81 50 75C58 69 65 69 73 75C81 81 88 81 96 75C104 69 111 69 116 74"
      />
    </svg>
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
