"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { DESIGN_TOKENS } from "@/lib/design-tokens";
import { Badge, type BadgeTone } from "./Badge";

type HoldState = "normal" | "warning" | "expired";

export interface HoldBannerProps {
  remainingSeconds: number;
  live?: boolean;
  state?: HoldState;
  description: ReactNode;
  action?: ReactNode;
  onExpire?: () => void;
  className?: string;
}

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

interface HoldStateConfig {
  tone: BadgeTone;
  label: string;
}

const STATE_CONFIG: Record<HoldState, HoldStateConfig> = {
  normal: { tone: "accent", label: "10m Hold Active" },
  warning: { tone: "warning", label: "Expiring Soon" },
  expired: { tone: "error", label: "Hold Expired" },
};

interface CountdownSnapshot {
  base: number;
  remaining: number;
}

export function HoldBanner({
  remainingSeconds,
  live = false,
  state: explicitState,
  description,
  action,
  onExpire,
  className,
}: HoldBannerProps) {
  const safeBase = Math.max(0, Math.floor(remainingSeconds));
  const [snapshot, setSnapshot] = useState<CountdownSnapshot>({
    base: safeBase,
    remaining: safeBase,
  });
  const expiredNotifiedRef = useRef(false);
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  let seconds = safeBase;
  if (live) {
    if (snapshot.base === safeBase) {
      seconds = snapshot.remaining;
    } else {
      seconds = safeBase;
    }
  }

  useEffect(() => {
    expiredNotifiedRef.current = false;
    if (!live || safeBase <= 0) {
      return;
    }
    const deadlineMs = Date.now() + safeBase * 1000;

    const sync = () => {
      const left = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setSnapshot({ base: safeBase, remaining: left });
    };

    const interval = window.setInterval(sync, 1000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        sync();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [live, safeBase]);

  useEffect(() => {
    if (!live || safeBase <= 0) {
      return;
    }
    if (seconds === 0 && !expiredNotifiedRef.current) {
      expiredNotifiedRef.current = true;
      onExpireRef.current?.();
    }
  }, [live, safeBase, seconds]);

  let derivedState: HoldState = "normal";
  if (seconds <= 0) {
    derivedState = "expired";
  } else if (seconds < DESIGN_TOKENS.HOLD_WARNING_SECONDS) {
    derivedState = "warning";
  }
  const resolvedState: HoldState = explicitState ?? derivedState;

  const badge = STATE_CONFIG[resolvedState];
  let announcement = "";
  if (resolvedState === "expired") {
    announcement = "Your hold has expired.";
  } else if (resolvedState === "warning") {
    announcement = "Your hold is expiring soon: less than two minutes left.";
  }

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
        <p className="meta-text hold-banner-note">{description}</p>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-end">
        <div>
          <div className="meta-text">Expires in</div>
          <div className="hold-timer-value">{formatCountdown(seconds)}</div>
        </div>
        {action}
      </div>
    </div>
  );
}
