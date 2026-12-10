/**
 * Pure formatting, grouping, URL and cache-tag helpers for the itinerary pages
 * (ITN-03, ITN-09, ITN-14, ITN-18, ITN-21). Safe to import from server and client components.
 */

import {
  ApiError,
  type BudgetCategory,
  type CategoryTotals,
  type CountryOption,
  type ItineraryCityGroup,
  type ItineraryDay,
  type ItineraryDetail,
  type ItineraryTransportCost,
} from "@/lib/api";

/** Single source of truth for Next.js `'use cache'` / `updateTag` keys. */
export const ITINERARY_CACHE_TAGS = {
  publicAll: "itinerary-public",
  public: (itineraryId: string) => `itinerary-public:${itineraryId}`,
} as const;

/** Platform currency (PAY-04) and the public view's default display currency (ITN-21). */
export const DEFAULT_CURRENCY = "USD";

/** ITN-14: labels for the four entry categories. */
export const BUDGET_CATEGORY_LABELS: Record<BudgetCategory, string> = {
  food: "Food",
  accommodation: "Accommodation",
  inCityTransport: "In-city transport",
  activities: "Activities",
};

/** ITN-14, ITN-16: the five summary categories, in display order. */
export const CATEGORY_TOTAL_ROWS: { key: keyof CategoryTotals; label: string }[] = [
  { key: "accommodation", label: "Accommodation" },
  { key: "food", label: "Food" },
  { key: "activities", label: "Activities" },
  { key: "inCityTransport", label: "In-city transport" },
  { key: "intercityTransport", label: "Intercity transport" },
];

/**
 * Formats a major-unit amount in any ISO currency, keeping cents only when
 * present (itinerary amounts allow 2 decimals, ITN-14).
 */
export function formatAmount(amount: number, currency: string): string {
  const fractionDigits = Number.isInteger(amount) ? 0 : 2;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(fractionDigits)} ${currency}`;
  }
}

const DAY_DATE_UTC = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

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

function parseDateOnly(iso: string): Date | null {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(Date.UTC(y, m - 1, d));
}

/** "Sun, Dec 20" for a YYYY-MM-DD day date (UTC, never shifts with the viewer's zone). */
export function formatDayDate(iso: string): string {
  const date = parseDateOnly(iso);
  return date ? DAY_DATE_UTC.format(date) : iso;
}

/** "Dec 20, 2026" for a YYYY-MM-DD date or ISO timestamp. */
export function formatDateWithYear(iso: string): string {
  const date = parseDateOnly(iso);
  return date ? SHORT_DATE_YEAR_UTC.format(date) : iso;
}

/** "Dec 20 – Dec 27, 2026", or a single date when the span is one day. */
export function formatDateSpan(start: string, end: string | null): string {
  const startDate = parseDateOnly(start);
  const endDate = end ? parseDateOnly(end) : null;
  if (!startDate) return start;
  if (!endDate || endDate.getTime() === startDate.getTime()) {
    return SHORT_DATE_YEAR_UTC.format(startDate);
  }
  const sameYear = startDate.getUTCFullYear() === endDate.getUTCFullYear();
  const startLabel = sameYear
    ? SHORT_DATE_UTC.format(startDate)
    : SHORT_DATE_YEAR_UTC.format(startDate);
  return `${startLabel} – ${SHORT_DATE_YEAR_UTC.format(endDate)}`;
}

/** Adds whole days to a YYYY-MM-DD date and returns YYYY-MM-DD. */
export function addDaysIso(iso: string, days: number): string {
  const date = parseDateOnly(iso);
  if (!date) return iso;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function formatDayCount(count: number): string {
  return `${count} ${count === 1 ? "day" : "days"}`;
}

/** Maps ISO-2 codes to country names; unknown codes stay as codes. */
export function buildCountryNames(countries: CountryOption[]): Map<string, string> {
  return new Map(countries.map((country) => [country.code.toUpperCase(), country.name]));
}

export function formatCountries(codes: string[], names?: Map<string, string>): string {
  return codes.map((code) => names?.get(code.toUpperCase()) ?? code).join(", ");
}

export interface CityGroupWithDays {
  group: ItineraryCityGroup;
  days: ItineraryDay[];
}

/** ITN-09: attaches each city group's days (day numbers are 1-based positions). */
export function groupDaysByCity(detail: ItineraryDetail): CityGroupWithDays[] {
  return detail.cityGroups.map((group) => ({
    group,
    days: detail.days.slice(group.firstDayNumber - 1, group.lastDayNumber),
  }));
}

/** ITN-16: transport costs keyed by the day they are attached to. */
export function transportCostsByDay(
  detail: ItineraryDetail,
): Map<string, ItineraryTransportCost[]> {
  const map = new Map<string, ItineraryTransportCost[]>();
  for (const cost of detail.transportCosts) {
    const list = map.get(cost.dayId) ?? [];
    list.push(cost);
    map.set(cost.dayId, list);
  }
  return map;
}

/** GEN-16: the backend's validation messages, or a calm fallback. */
export function describeApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    const message = err.messages.join(" ").trim();
    return message || fallback;
  }
  return fallback;
}

/** Builds a URL with non-empty query parameters. */
export function buildItineraryQueryHref(
  basePath: string,
  params: Record<string, string | number | undefined | null>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }
  const query = search.toString();
  return query ? `${basePath}?${query}` : basePath;
}

/** Parses an optional whole number from a query value, or undefined. */
export function parseOptionalInt(
  raw: string | string[] | undefined,
  min: number,
  max: number,
): number | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !/^\d+$/.test(value.trim())) return undefined;
  const parsed = Number.parseInt(value, 10);
  return parsed >= min && parsed <= max ? parsed : undefined;
}

/** Parses a query parameter into a positive 1-indexed page number. */
export function parsePageParam(raw: string | string[] | null | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return 1;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

/** Extracts a single trimmed string from a Next.js searchParam value. */
export function readQueryValue(raw: string | string[] | undefined, maxLength?: number): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return "";
  const trimmed = value.trim();
  return maxLength ? trimmed.slice(0, maxLength) : trimmed;
}

/** Saves a Blob as a file through a temporary object URL (ITN-28). */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A file-system safe name for the exported PDF. */
export function pdfFileName(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "itinerary"}.pdf`;
}
