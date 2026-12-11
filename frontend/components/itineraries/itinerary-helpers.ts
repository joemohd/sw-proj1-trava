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
import {
  formatMoney,
  formatShortDateUtc,
  formatShortDateWithYearUtc,
  parseDateOnlyUtc,
  plural,
} from "@/lib/format";

export const ITINERARY_CACHE_TAGS = {
  publicAll: "itinerary-public",
  public: (itineraryId: string) => `itinerary-public:${itineraryId}`,
} as const;

export const DEFAULT_CURRENCY = "USD";

export const BUDGET_CATEGORY_LABELS: Record<BudgetCategory, string> = {
  food: "Food",
  accommodation: "Accommodation",
  inCityTransport: "In-city transport",
  activities: "Activities",
};

export interface CategoryTotalRow {
  key: keyof CategoryTotals;
  label: string;
}

export const CATEGORY_TOTAL_ROWS: CategoryTotalRow[] = [
  { key: "accommodation", label: "Accommodation" },
  { key: "food", label: "Food" },
  { key: "activities", label: "Activities" },
  { key: "inCityTransport", label: "In-city transport" },
  { key: "intercityTransport", label: "Intercity transport" },
];

export function formatAmount(amount: number, currency: string): string {
  return formatMoney(amount, currency, { allowCents: true });
}

const DAY_DATE_UTC = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function formatDayDate(iso: string): string {
  const date = parseDateOnlyUtc(iso);
  if (date) {
    return DAY_DATE_UTC.format(date);
  }
  return iso;
}

export function formatDateWithYear(iso: string): string {
  return formatShortDateWithYearUtc(iso);
}

export function formatDateSpan(start: string, end: string | null): string {
  const startDate = parseDateOnlyUtc(start);
  if (!startDate) {
    return start;
  }
  let endDate: Date | null = null;
  if (end) {
    endDate = parseDateOnlyUtc(end);
  }
  if (!endDate || endDate.getTime() === startDate.getTime()) {
    return formatShortDateWithYearUtc(start);
  }
  const sameYear = startDate.getUTCFullYear() === endDate.getUTCFullYear();
  let startLabel: string;
  if (sameYear) {
    startLabel = formatShortDateUtc(start);
  } else {
    startLabel = formatShortDateWithYearUtc(start);
  }
  return `${startLabel} – ${formatShortDateWithYearUtc(end!)}`;
}

export function addDaysIso(iso: string, days: number): string {
  const date = parseDateOnlyUtc(iso);
  if (!date) {
    return iso;
  }
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function formatDayCount(count: number): string {
  return plural(count, "day", "days");
}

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

export function groupDaysByCity(detail: ItineraryDetail): CityGroupWithDays[] {
  return detail.cityGroups.map((group) => ({
    group,
    days: detail.days.slice(group.firstDayNumber - 1, group.lastDayNumber),
  }));
}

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

export function describeApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    const message = err.messages.join(" ").trim();
    return message || fallback;
  }
  return fallback;
}

export function parseOptionalInt(
  raw: string | string[] | undefined,
  min: number,
  max: number,
): number | undefined {
  let value: string | undefined;
  if (Array.isArray(raw)) {
    value = raw[0];
  } else {
    value = raw;
  }
  if (!value || !/^\d+$/.test(value.trim())) {
    return undefined;
  }
  const parsed = Number.parseInt(value, 10);
  if (parsed >= min && parsed <= max) {
    return parsed;
  }
  return undefined;
}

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

export function pdfFileName(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "itinerary"}.pdf`;
}
