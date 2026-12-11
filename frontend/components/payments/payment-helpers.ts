import type { BadgeTone } from "@/components/ui";
import {
  ApiError,
  PLATFORM_CURRENCY,
  type PaymentBookingType,
  type RefundStatus,
  type RefundTier,
} from "@/lib/api";
import {
  formatCents,
  formatDateTime,
  holdSecondsLeft,
} from "@/lib/format";

export const VERIFY_POLL_INTERVAL_MS = 2500;
export const VERIFY_POLL_MAX_ATTEMPTS = 6;
export const VERIFY_BACKOFF_MS = [0, 1000, 1500, 2500, 4000] as const;

export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function formatPaymentAmount(
  cents: number | null | undefined,
  currency: string = PLATFORM_CURRENCY,
): string {
  return formatCents(cents, currency, { exact: true });
}

export function formatTimestamp(iso: string | null | undefined): string {
  return formatDateTime(iso);
}

export function secondsUntil(iso: string, nowMs: number): number {
  return holdSecondsLeft(iso, nowMs) ?? 0;
}

export const BOOKING_TYPE_LABEL: Record<PaymentBookingType, string> = {
  flight: "Flight",
  hotel: "Hotel",
};

export const SERVICE_START_LABEL: Record<"airline" | "hotel", string> = {
  airline: "departure",
  hotel: "check-in",
};

export function describeTierWindow(tier: RefundTier, serviceStart: string): string {
  if (tier.daysBefore <= 0) {
    return `Any time before ${serviceStart}`;
  }
  let unit = "days";
  if (tier.daysBefore === 1) {
    unit = "day";
  }
  return `${tier.daysBefore} ${unit} or more before ${serviceStart}`;
}

export function sortTiersForDisplay(tiers: RefundTier[]): RefundTier[] {
  return [...tiers].sort((a, b) => b.daysBefore - a.daysBefore);
}

export const REFUND_STATUS_TONE: Record<RefundStatus, BadgeTone> = {
  Pending: "warning",
  Refunded: "success",
  Failed: "error",
};

export type PaymentConflict = "hold-expired" | "already-paid" | "closed" | "policies" | "other";

export function classifyConflict(error: ApiError): PaymentConflict {
  const message = error.messages.join(" ").toLowerCase();
  if (message.includes("hold") && message.includes("expired")) {
    return "hold-expired";
  }
  if (message.includes("already succeeded")) {
    return "already-paid";
  }
  if (message.includes("accept the booking policies")) {
    return "policies";
  }
  if (/\b(expired)\b/.test(message)) {
    return "hold-expired";
  }
  if (/\b(confirmed|completed)\b/.test(message)) {
    return "already-paid";
  }
  if (/\b(cancelled|canceled)\b/.test(message)) {
    return "closed";
  }
  return "other";
}

export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return error.messages[0] ?? fallback;
  }
  return fallback;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export function shortId(id: string): string {
  if (id.length > 8) {
    return `…${id.slice(-8)}`;
  }
  return id;
}
