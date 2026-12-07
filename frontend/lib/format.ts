/**
 * Shared date, time, and currency formatting utilities.
 */

const SHORT_DATE_UTC = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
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

/**
 * Formats an ISO date or timestamp's calendar date (YYYY-MM-DD) in UTC
 * so date-only values (check-in, itinerary start, local flight date)
 * never shift across local timezones.
 */
export function formatShortDateUtc(iso: string): string {
  const dateOnly = iso.slice(0, 10);
  const [y, m, d] = dateOnly.split("-").map(Number);
  if (!y || !m || !d) return dateOnly;
  return SHORT_DATE_UTC.format(new Date(Date.UTC(y, m - 1, d)));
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
 * Formats the duration between two ISO UTC timestamps (e.g. "3h 45m", "2h").
 */
export function formatDuration(
  departureUtc: string,
  arrivalUtc: string,
): string {
  const start = Date.parse(departureUtc);
  const end = Date.parse(arrivalUtc);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return "—";
  const totalMinutes = Math.round((end - start) / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`;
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
 */
export function formatCents(
  cents: number | null | undefined,
  currency = "USD",
): string {
  if (cents === null || cents === undefined) return "—";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
    }).format(cents / 100);
  } catch {
    return `${(cents / 100).toLocaleString()} ${currency}`;
  }
}

/**
 * Formats a major-unit monetary amount in any ISO currency code (e.g. itinerary budgets).
 */
export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${Math.round(amount).toLocaleString()} ${currency}`;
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
