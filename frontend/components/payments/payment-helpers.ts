import type { BadgeTone } from "@/components/ui";
import {
  ApiError,
  PLATFORM_CURRENCY,
  type PaymentBookingType,
  type RefundStatus,
  type RefundTier,
} from "@/lib/api";

/** Time between automatic payment status checks while Stripe/backend verification settles. */
export const VERIFY_POLL_INTERVAL_MS = 2500;
/** Automatic status checks before falling back to the manual "Refresh status" button. */
export const VERIFY_POLL_MAX_ATTEMPTS = 6;

const TIMESTAMP_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/**
 * PAY-04: integer cents in the single platform currency, always with two
 * decimals on payment surfaces (receipts read as exact amounts). No FX conversion.
 */
export function formatPaymentAmount(
  cents: number | null | undefined,
  currency: string = PLATFORM_CURRENCY,
): string {
  if (cents === null || cents === undefined) return "—";
  const code = currency.toUpperCase();
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${code}`;
  }
}

/** Viewer-local date and time for UTC timestamps (acceptance, refund creation). */
export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : TIMESTAMP_FORMAT.format(date);
}

/** Whole seconds left on a hold deadline (0 when passed or unparseable). */
export function secondsUntil(iso: string, nowMs: number): number {
  const deadline = Date.parse(iso);
  if (Number.isNaN(deadline)) return 0;
  return Math.max(0, Math.floor((deadline - nowMs) / 1000));
}

export const BOOKING_TYPE_LABEL: Record<PaymentBookingType, string> = {
  flight: "Flight",
  hotel: "Hotel",
};

/** What a cancellation tier is measured against. */
export const SERVICE_START_LABEL: Record<"airline" | "hotel", string> = {
  airline: "departure",
  hotel: "check-in",
};

/** "14 days or more before departure" / "Up to departure" for the 0-day tier. */
export function describeTierWindow(tier: RefundTier, serviceStart: string): string {
  if (tier.daysBefore <= 0) return `Any time before ${serviceStart}`;
  const unit = tier.daysBefore === 1 ? "day" : "days";
  return `${tier.daysBefore} ${unit} or more before ${serviceStart}`;
}

/** Tiers listed from the most generous (furthest out) down, as a traveller reads them. */
export function sortTiersForDisplay(tiers: RefundTier[]): RefundTier[] {
  return [...tiers].sort((a, b) => b.daysBefore - a.daysBefore);
}

export const REFUND_STATUS_TONE: Record<RefundStatus, BadgeTone> = {
  Pending: "warning",
  Refunded: "success",
  Failed: "error",
};

export type PaymentConflict = "hold-expired" | "already-paid" | "closed" | "policies" | "other";

/**
 * Classifies a 409 from the payments/policies endpoints. The backend reports
 * these as human messages, so match on stable keywords.
 */
export function classifyConflict(error: ApiError): PaymentConflict {
  const message = error.messages.join(" ").toLowerCase();
  if (message.includes("hold") && message.includes("expired")) return "hold-expired";
  if (message.includes("already succeeded")) return "already-paid";
  if (message.includes("accept the booking policies")) return "policies";
  if (/\b(expired)\b/.test(message)) return "hold-expired";
  if (/\b(confirmed|completed)\b/.test(message)) return "already-paid";
  if (/\b(cancelled|canceled)\b/.test(message)) return "closed";
  return "other";
}

export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.messages[0] ?? fallback;
  return fallback;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

/** Shortened id for headings and summaries; the full id stays available in the ledger. */
export function shortId(id: string): string {
  return id.length > 8 ? `…${id.slice(-8)}` : id;
}
