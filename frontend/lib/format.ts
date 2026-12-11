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

export function parseDateOnlyUtc(iso: string): Date | null {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) {
    return null;
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (Number.isFinite(date.getTime())) {
    return date;
  }
  return null;
}

export function formatShortDateUtc(iso: string): string {
  const date = parseDateOnlyUtc(iso);
  if (date) {
    return SHORT_DATE_UTC.format(date);
  }
  return iso.slice(0, 10);
}

export function formatShortDateWithYearUtc(iso: string): string {
  const date = parseDateOnlyUtc(iso);
  if (date) {
    return SHORT_DATE_YEAR_UTC.format(date);
  }
  return iso.slice(0, 10);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) {
    return "—";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return DATE_TIME_LOCAL.format(date);
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return SHORT_DATE_LOCAL.format(date);
}

export function formatTodayLabel(date: Date = new Date()): string {
  return TODAY_LABEL.format(date);
}

export interface ParsedLocalTime {
  time: string;
  date: string;
}

export function parseLocalTime(localTime: string): ParsedLocalTime {
  const [datePart = "", timePart = ""] = localTime.split("T");
  return {
    date: datePart,
    time: timePart.slice(0, 5) || localTime,
  };
}

export function formatDurationMinutes(totalMinutes: number): string {
  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) {
    return "—";
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = Math.round(totalMinutes % 60);
  if (hours === 0) {
    return `${mins}m`;
  }
  if (mins === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${mins}m`;
}

export function formatDuration(
  departureUtc: string,
  arrivalUtc: string,
): string {
  const start = Date.parse(departureUtc);
  const end = Date.parse(arrivalUtc);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
    return "—";
  }
  return formatDurationMinutes(Math.round((end - start) / 60_000));
}

export function getDaysUntil(
  isoTimestamp: string,
  nowMs: number = Date.now(),
): number | null {
  const target = Date.parse(isoTimestamp);
  if (Number.isNaN(target)) {
    return null;
  }
  const diffDays = Math.ceil((target - nowMs) / 86_400_000);
  if (diffDays >= 0) {
    return diffDays;
  }
  return null;
}

export function getTimeOfDayGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) {
    return "Good morning";
  }
  if (hour < 18) {
    return "Good afternoon";
  }
  return "Good evening";
}

export interface FormatCentsOptions {
  exact?: boolean;
}

export function formatCents(
  cents: number | null | undefined,
  currency = "USD",
  options?: FormatCentsOptions,
): string {
  if (cents === null || cents === undefined) {
    return "—";
  }
  const code = currency.toUpperCase();
  const exact = options?.exact ?? false;
  let minimumFractionDigits: number | undefined;
  if (exact) {
    minimumFractionDigits = 2;
  }
  let maximumFractionDigits: number;
  if (exact || cents % 100 !== 0) {
    maximumFractionDigits = 2;
  } else {
    maximumFractionDigits = 0;
  }
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits,
      maximumFractionDigits,
    }).format(cents / 100);
  } catch {
    let value: string;
    if (exact) {
      value = (cents / 100).toFixed(2);
    } else {
      value = (cents / 100).toLocaleString("en-US");
    }
    return `${value} ${code}`;
  }
}

export interface FormatMoneyOptions {
  allowCents?: boolean;
  exact?: boolean;
}

export function formatMoney(
  amount: number,
  currency: string,
  options?: FormatMoneyOptions,
): string {
  const exact = Boolean(options?.exact);
  const showDecimals = Boolean(options?.allowCents && !Number.isInteger(amount));
  let formatOptions: Intl.NumberFormatOptions;
  if (exact) {
    formatOptions = {
      style: "currency",
      currency,
    };
  } else {
    let fractionDigits: number;
    if (showDecimals) {
      fractionDigits = 2;
    } else {
      fractionDigits = 0;
    }
    formatOptions = {
      style: "currency",
      currency,
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    };
  }
  try {
    return new Intl.NumberFormat("en-US", formatOptions).format(amount);
  } catch {
    let formattedAmount: string;
    if (exact || showDecimals) {
      formattedAmount = amount.toFixed(2);
    } else {
      formattedAmount = Math.round(amount).toLocaleString("en-US");
    }
    return `${formattedAmount} ${currency}`;
  }
}

export function plural(count: number, one: string, many: string): string {
  let unit: string;
  if (count === 1) {
    unit = one;
  } else {
    unit = many;
  }
  return `${count} ${unit}`;
}

export function holdSecondsLeft(
  iso: string | null | undefined,
  now = Date.now(),
): number | null {
  if (!iso) {
    return null;
  }
  const deadline = Date.parse(iso);
  if (Number.isNaN(deadline)) {
    return null;
  }
  return Math.max(0, Math.floor((deadline - now) / 1000));
}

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

export function formatAuditAction(action: string): string {
  return action.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatPersonName(
  person: unknown,
  fallback = "Deleted user",
): string {
  if (!person || typeof person !== "object") {
    return fallback;
  }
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
