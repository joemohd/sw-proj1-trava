"use client";

import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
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

type TooltipSide = "top" | "bottom";
type TooltipAlign = "center" | "start" | "end";

/**
 * WCAG 1.4.13 compliant tooltip: 350ms hover delay (0ms on keyboard focus),
 * hoverable content, Escape-key dismissible, and viewport collision flipping.
 */
export function Tooltip({
  content,
  delayMs = DESIGN_TOKENS.TOOLTIP_DELAY_MS,
  className,
  children,
}: TooltipProps) {
  const tooltipId = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [side, setSide] = useState<TooltipSide>("top");
  const [align, setAlign] = useState<TooltipAlign>("center");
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

  const updatePlacement = useCallback(() => {
    const anchor = anchorRef.current;
    const tip = tooltipRef.current;
    if (!anchor || !tip) return;

    const anchorRect = anchor.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const margin = 12;

    const needsBottom = anchorRect.top < tipRect.height + margin;
    setSide(needsBottom ? "bottom" : "top");

    const halfWidth = tipRect.width / 2;
    const centerX = anchorRect.left + anchorRect.width / 2;
    if (centerX - halfWidth < margin) {
      setAlign("start");
    } else if (centerX + halfWidth > window.innerWidth - margin) {
      setAlign("end");
    } else {
      setAlign("center");
    }
  }, []);

  const show = useCallback(
    (delay: number) => {
      clearTimers();
      const open = () => {
        updatePlacement();
        setVisible(true);
      };
      if (delay === 0) {
        open();
      } else {
        showTimerRef.current = window.setTimeout(open, delay);
      }
    },
    [clearTimers, updatePlacement],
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

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      hide(0);
    }
  };

  const describedBy = isValidElement(children)
    ? cn(children.props["aria-describedby"] as string | undefined, tooltipId)
    : undefined;

  const trigger = isValidElement(children)
    ? cloneElement(children, { "aria-describedby": describedBy })
    : children;

  return (
    <div
      ref={anchorRef}
      className={cn("tooltip-anchor", className)}
      onPointerEnter={() => show(delayMs)}
      onPointerLeave={() => hide()}
      onFocus={() => show(0)}
      onBlur={handleBlur}
    >
      {trigger}
      <div
        ref={tooltipRef}
        id={tooltipId}
        role="tooltip"
        data-visible={visible ? "true" : undefined}
        data-side={side}
        data-align={align}
        className="ui-tooltip"
      >
        {content}
      </div>
    </div>
  );
}
