"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { DESIGN_TOKENS } from "@/lib/design-tokens";
import { Badge, type BadgeTone } from "./Badge";

export type HoldState = "normal" | "warning" | "expired";

export interface HoldBannerProps {
  /** Remaining hold seconds (e.g. 600 for 10m hold). Automatically counts down when `live` is true. */
  remainingSeconds: number;
  /** Enables a 1-second live countdown tick (default false for static/controlled display). */
  live?: boolean;
  /** Optional explicit state override (otherwise derived from `remainingSeconds`: <120s warning, 0 expired). */
  state?: HoldState;
  /** Description shown beneath the status badge (e.g. seat/room reserved notice). */
  description: ReactNode;
  /** Optional direct action (e.g. "Complete payment" or "Re-check availability"). */
  action?: ReactNode;
  /** Called once when a live countdown reaches 0. */
  onExpire?: () => void;
  className?: string;
}

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const STATE_CONFIG: Record<HoldState, { tone: BadgeTone; label: string }> = {
  normal: { tone: "accent", label: "10m Hold Active" },
  warning: { tone: "warning", label: "Expiring Soon" },
  expired: { tone: "error", label: "Hold Expired" },
};

/**
 * 10-minute flight/hotel inventory hold banner with automatic `normal` -> `warning` (<2m)
 * -> `expired` (00:00) visual and accessible status transitions.
 */
export function HoldBanner({
  remainingSeconds,
  live = false,
  state: explicitState,
  description,
  action,
  onExpire,
  className,
}: HoldBannerProps) {
  const [tick, setTick] = useState({ base: remainingSeconds, elapsed: 0 });
  const elapsed = tick.base === remainingSeconds ? tick.elapsed : 0;
  const seconds = live ? Math.max(0, remainingSeconds - elapsed) : Math.max(0, remainingSeconds);

  useEffect(() => {
    if (!live || seconds <= 0) return;

    const interval = window.setInterval(() => {
      setTick((prev) => {
        const nextElapsed = (prev.base === remainingSeconds ? prev.elapsed : 0) + 1;
        if (remainingSeconds - nextElapsed <= 0) {
          window.clearInterval(interval);
          onExpire?.();
        }
        return { base: remainingSeconds, elapsed: nextElapsed };
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [live, onExpire, remainingSeconds, seconds]);

  const resolvedState: HoldState =
    explicitState ??
    (seconds <= 0
      ? "expired"
      : seconds < DESIGN_TOKENS.HOLD_WARNING_SECONDS
        ? "warning"
        : "normal");

  const badge = STATE_CONFIG[resolvedState];
  const announcement =
    resolvedState === "expired"
      ? "Your hold has expired."
      : resolvedState === "warning"
        ? "Your hold is expiring soon: less than two minutes left."
        : "";

  return (
    <div
      className={cn("hold-banner", className)}
      data-hold-state={resolvedState}
      role="region"
      aria-label="Reservation hold timer"
    >
      <span className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </span>

      <div>
        <Badge tone={badge.tone}>{badge.label}</Badge>
        <p
          className="meta-text"
          style={{ marginBlockStart: "var(--space-2)", color: "var(--text-primary)" }}
        >
          {description}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-4" style={{ textAlign: "end" }}>
        <div>
          <div className="meta-text">Expires in</div>
          <div className="hold-timer-value">{formatCountdown(seconds)}</div>
        </div>
        {action}
      </div>
    </div>
  );
}
