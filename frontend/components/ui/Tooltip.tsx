"use client";

import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";
import { DESIGN_TOKENS } from "@/lib/design-tokens";

export interface TooltipProps {
  content: ReactNode;
  delayMs?: number;
  className?: string;
  children: ReactElement<Record<string, unknown>>;
}

/**
 * WCAG 1.4.13 compliant tooltip: 350ms hover delay (0ms on keyboard focus),
 * hoverable content, and Escape-key dismissible.
 */
export function Tooltip({
  content,
  delayMs = DESIGN_TOKENS.TOOLTIP_DELAY_MS,
  className,
  children,
}: TooltipProps) {
  const tooltipId = useId();
  const [visible, setVisible] = useState(false);
  const showTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (showTimerRef.current !== null) {
      window.clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const show = useCallback(
    (delay: number) => {
      clearTimers();
      if (delay === 0) {
        setVisible(true);
      } else {
        showTimerRef.current = window.setTimeout(() => setVisible(true), delay);
      }
    },
    [clearTimers],
  );

  const hide = useCallback(
    (delay: number = DESIGN_TOKENS.TOOLTIP_HIDE_DELAY_MS) => {
      clearTimers();
      if (delay === 0) {
        setVisible(false);
      } else {
        hideTimerRef.current = window.setTimeout(() => setVisible(false), delay);
      }
    },
    [clearTimers],
  );

  useEffect(() => {
    if (!visible) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide(0);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [hide, visible]);

  useEffect(() => clearTimers, [clearTimers]);

  const describedBy = isValidElement(children)
    ? cn(children.props["aria-describedby"] as string | undefined, tooltipId)
    : undefined;

  const trigger = isValidElement(children)
    ? cloneElement(children, { "aria-describedby": describedBy })
    : children;

  return (
    <div
      className={cn("tooltip-anchor", className)}
      onPointerEnter={() => show(delayMs)}
      onPointerLeave={() => hide()}
      onFocus={() => show(0)}
      onBlur={() => hide(0)}
    >
      {trigger}
      <div
        id={tooltipId}
        role="tooltip"
        data-visible={visible ? "true" : undefined}
        className="ui-tooltip"
      >
        {content}
      </div>
    </div>
  );
}
