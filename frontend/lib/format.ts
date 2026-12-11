/**
 * Shared date, time, currency, and status formatting utilities.
 * Single source of truth for display formatting across the frontend.
 */
import type { BadgeTone } from "@/components/ui";

const SHORT_DATE_UTC = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const SHORT_DATE_YEAR_UTC = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

const SHORT_DATE_LOCAL = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

const TODAY_LABEL = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
});

const DATE_TIME_LOCAL = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Reads just the ISO calendar date without applying a timezone offset. */
export function parseDateOnlyUtc(iso: string): Date | null {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  return Number.isFinite(date.getTime()) ? date : null;
}

/**
 * Formats an ISO date or timestamp's calendar date (YYYY-MM-DD) in UTC
 * so date-only values (check-in, itinerary start, local flight date)
 * never shift across local timezones.
 */
export function formatShortDateUtc(iso: string): string {
  const date = parseDateOnlyUtc(iso);
  return date ? SHORT_DATE_UTC.format(date) : iso.slice(0, 10);
}

/**
 * Formats an ISO date-only or timestamp as "Dec 7, 2026" in UTC.
 */
export function formatShortDateWithYearUtc(iso: string): string {
  const date = parseDateOnlyUtc(iso);
  return date ? SHORT_DATE_YEAR_UTC.format(date) : iso.slice(0, 10);
}

/**
 * Formats an ISO timestamp in the viewer's local timezone (e.g. "Dec 10, 2026, 02:46 PM").
 */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : DATE_TIME_LOCAL.format(date);
}

/**
 * Formats an ISO timestamp in the viewer's local timezone (e.g. "Dec 7").
 */
export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return SHORT_DATE_LOCAL.format(date);
}

/**
 * Formats a Date as a short weekday + date label (e.g. "Mon, Dec 7").
 */
export function formatTodayLabel(date: Date = new Date()): string {
  return TODAY_LABEL.format(date);
}

/**
 * Splits an airport-local ISO string (`YYYY-MM-DDTHH:mm...`) into date and HH:mm.
 */
export function parseLocalTime(localTime: string): {
  time: string;
  date: string;
} {
  const [datePart = "", timePart = ""] = localTime.split("T");
  return {
    date: datePart,
    time: timePart.slice(0, 5) || localTime,
  };
}

/**
 * Formats a duration in whole minutes (e.g. "3h 45m", "2h", "45m").
 */
export function formatDurationMinutes(totalMinutes: number): string {
  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) return "—";
  const hours = Math.floor(totalMinutes / 60);
  const mins = Math.round(totalMinutes % 60);
  if (hours === 0) return `${mins}m`;
  return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`;
}

/**
 * Formats the duration between two ISO UTC timestamps (e.g. "3h 45m", "2h").
 */
export function formatDuration(
  departureUtc: string,
  arrivalUtc: string,
): string {
  const start = Date.parse(departureUtc);
  const end = Date.parse(arrivalUtc);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return "—";
  return formatDurationMinutes(Math.round((end - start) / 60_000));
}

/**
 * Returns whole days remaining until an ISO timestamp, or null if invalid/past.
 */
export function getDaysUntil(
  isoTimestamp: string,
  nowMs: number = Date.now(),
): number | null {
  const target = Date.parse(isoTimestamp);
  if (Number.isNaN(target)) return null;
  const diffDays = Math.ceil((target - nowMs) / 86_400_000);
  return diffDays >= 0 ? diffDays : null;
}

/**
 * Returns a time-of-day greeting for the given local Date.
 */
export function getTimeOfDayGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/**
 * Formats an integer amount in cents (default USD, single platform currency per PAY-04).
 * Pass `{ exact: true }` on payment/receipt surfaces to always show two decimal places.
 */
export function formatCents(
  cents: number | null | undefined,
  currency = "USD",
  options?: { exact?: boolean },
): string {
  if (cents === null || cents === undefined) return "—";
  const code = currency.toUpperCase();
  const exact = options?.exact ?? false;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: exact ? 2 : undefined,
      maximumFractionDigits: exact || cents % 100 !== 0 ? 2 : 0,
    }).format(cents / 100);
  } catch {
    const value = exact
      ? (cents / 100).toFixed(2)
      : (cents / 100).toLocaleString("en-US");
    return `${value} ${code}`;
  }
}

/**
 * Formats a major-unit monetary amount in any ISO currency code (e.g. itinerary budgets).
 * Pass `{ allowCents: true }` to keep 2 decimals when the amount is fractional.
 */
export function formatMoney(
  amount: number,
  currency: string,
  options?: { allowCents?: boolean },
): string {
  const showDecimals = Boolean(options?.allowCents && !Number.isInteger(amount));
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: showDecimals ? 2 : 0,
      maximumFractionDigits: showDecimals ? 2 : 0,
    }).format(amount);
  } catch {
    return `${showDecimals ? amount.toFixed(2) : Math.round(amount).toLocaleString("en-US")} ${currency}`;
  }
}

/** Formats a singular/plural count label (e.g. "1 night" / "3 nights"). */
export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Whole seconds remaining on an inventory hold deadline; null when absent/invalid. */
export function holdSecondsLeft(
  iso: string | null | undefined,
  now = Date.now(),
): number | null {
  if (!iso) return null;
  const deadline = Date.parse(iso);
  if (Number.isNaN(deadline)) return null;
  return Math.max(0, Math.floor((deadline - now) / 1000));
}

/** Maps a canonical booking status (GEN-11) to its semantic BadgeTone. */
export function bookingStatusTone(status: string | null | undefined): BadgeTone {
  switch (status) {
    case "Confirmed":
      return "success";
    case "Pending Payment":
      return "warning";
    case "Cancelled":
    case "Expired":
      return "error";
    default:
      return "accent";
  }
}

/**
 * Formats a snake_case admin audit action into Title Case (e.g. "suspend_user" -> "Suspend User").
 */
export function formatAuditAction(action: string): string {
  return action.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Resolves a human-readable display name from a guest/reviewer user record,
 * falling back to "Deleted user" per ACC-12 when anonymized or missing.
 */
export function formatPersonName(
  person: unknown,
  fallback = "Deleted user",
): string {
  if (!person || typeof person !== "object") return fallback;
  const record = person as Record<string, unknown>;
  if (typeof record.fullName === "string" && record.fullName.trim()) {
    return record.fullName.trim();
  }
  if (typeof record.name === "string" && record.name.trim()) {
    return record.name.trim();
  }
  const combined = [record.firstName, record.lastName]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .join(" ");
  return combined || fallback;
}
