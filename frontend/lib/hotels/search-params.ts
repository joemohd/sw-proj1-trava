/**
 * URL <-> criteria mapping for /hotels (HTL-11, HTL-12). Pure, so the server
 * page and the client search/filter forms read and write the same query string
 * and every action preserves the other criteria.
 *
 * Destination: `q` (free text, sent by CustomerSearchDesk) or explicit
 * `city` / `country` (e.g. from an itinerary city group, ITN-25).
 * Prices in the URL are integer cents, the same unit as the API (PAY-04).
 */
import { ROUTES } from "@/lib/routes";
import { validateStayDates, type StayErrors } from "./stay";

export const HOTEL_PAGE_SIZE = 10;
export const MAX_GUESTS = 40;
export const MAX_ROOMS = 10;

export type HotelSortKey = "" | "price-asc" | "price-desc" | "rating-desc" | "rating-asc";

export const HOTEL_SORT_OPTIONS: { value: HotelSortKey; label: string }[] = [
  { value: "", label: "Recommended" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "rating-desc", label: "Rating: high to low" },
  { value: "rating-asc", label: "Rating: low to high" },
];

export interface HotelSearchCriteria {
  /** Free-text destination (`q`). */
  q: string;
  /** Exact city / country names when the link supplied them directly. */
  city: string;
  country: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms: number;
  /** Integer cents */
  minPrice?: number;
  /** Integer cents */
  maxPrice?: number;
  minRating?: number;
  sort: HotelSortKey;
  page: number;
}

type RawParams = Record<string, string | string[] | undefined>;

function first(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value?.trim().slice(0, 120) ?? "";
}

function intInRange(raw: string, min: number, max: number): number | undefined {
  if (!/^\d+$/.test(raw)) return undefined;
  const value = Number(raw);
  return value >= min && value <= max ? value : undefined;
}

function parseSort(sortBy: string, sortOrder: string): HotelSortKey {
  if (sortBy !== "price" && sortBy !== "rating") return "";
  const order = sortOrder === "desc" ? "desc" : "asc";
  return `${sortBy}-${order}` as HotelSortKey;
}

export function parseHotelSearchParams(raw: RawParams): HotelSearchCriteria {
  return {
    q: first(raw.q),
    city: first(raw.city),
    country: first(raw.country),
    checkIn: first(raw.checkIn),
    checkOut: first(raw.checkOut),
    guests: intInRange(first(raw.guests), 1, MAX_GUESTS) ?? 1,
    rooms: intInRange(first(raw.rooms), 1, MAX_ROOMS) ?? 1,
    minPrice: intInRange(first(raw.minPrice), 0, Number.MAX_SAFE_INTEGER),
    maxPrice: intInRange(first(raw.maxPrice), 0, Number.MAX_SAFE_INTEGER),
    minRating: intInRange(first(raw.minRating), 1, 5),
    sort: parseSort(first(raw.sortBy), first(raw.sortOrder)),
    page: intInRange(first(raw.page), 1, 10_000) ?? 1,
  };
}

/** Display text for the destination field. */
export function destinationLabel(criteria: HotelSearchCriteria): string {
  return criteria.q || criteria.city || criteria.country;
}

export function hasActiveFilters(criteria: HotelSearchCriteria): boolean {
  return (
    criteria.minPrice !== undefined ||
    criteria.maxPrice !== undefined ||
    criteria.minRating !== undefined ||
    criteria.sort !== ""
  );
}

/** Builds a /hotels URL; `page` is dropped unless > 1. */
export function buildHotelSearchHref(criteria: HotelSearchCriteria): string {
  const [sortBy, sortOrder] = criteria.sort ? criteria.sort.split("-") : [];
  const entries: [string, string | number | undefined][] = [
    ["q", criteria.q || undefined],
    ["city", criteria.city || undefined],
    ["country", criteria.country || undefined],
    ["checkIn", criteria.checkIn || undefined],
    ["checkOut", criteria.checkOut || undefined],
    ["guests", criteria.guests],
    ["rooms", criteria.rooms > 1 ? criteria.rooms : undefined],
    ["minPrice", criteria.minPrice],
    ["maxPrice", criteria.maxPrice],
    ["minRating", criteria.minRating],
    ["sortBy", sortBy],
    ["sortOrder", sortOrder],
    ["page", criteria.page > 1 ? criteria.page : undefined],
  ];
  const params = new URLSearchParams();
  for (const [key, value] of entries) {
    if (value !== undefined) params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `${ROUTES.hotels}?${query}` : ROUTES.hotels;
}

/** Same search with price, rating and sort cleared (GEN-04 recovery). */
export function withoutFilters(criteria: HotelSearchCriteria): HotelSearchCriteria {
  return {
    ...criteria,
    minPrice: undefined,
    maxPrice: undefined,
    minRating: undefined,
    sort: "",
    page: 1,
  };
}

export interface CriteriaProblems {
  /** Dates missing entirely: prompt instead of error (the API requires them). */
  needsDates: boolean;
  stay: StayErrors;
  price?: string;
}

export function checkCriteria(criteria: HotelSearchCriteria, today?: string): CriteriaProblems {
  const needsDates = !criteria.checkIn && !criteria.checkOut;
  const stay = needsDates ? {} : validateStayDates(criteria.checkIn, criteria.checkOut, today);
  const price =
    criteria.minPrice !== undefined &&
    criteria.maxPrice !== undefined &&
    criteria.minPrice > criteria.maxPrice
      ? "The minimum price can't be higher than the maximum."
      : undefined;
  return { needsDates, stay, price };
}

export function isSearchable(problems: CriteriaProblems): boolean {
  return !problems.needsDates && !problems.stay.checkIn && !problems.stay.checkOut && !problems.price;
}
