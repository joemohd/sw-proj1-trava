import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

interface LogoMarkProps extends HTMLAttributes<HTMLSpanElement> {
  size?: number | string;
}

function LogoMark({ size = 32, className, style, ...props }: LogoMarkProps) {
  return (
    <span
      aria-hidden="true"
      className={cn("ui-icon ui-logo-mark", className)}
      style={{
        inlineSize: size,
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

export function Wordmark({ showMark = false, markSize = 28, className }: WordmarkProps) {
  return (
    <span className={cn("app-wordmark", className)}>
      {showMark && <LogoMark size={markSize} />}
      <span>trava</span>
    </span>
  );
}
