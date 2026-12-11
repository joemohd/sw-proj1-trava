import { DESIGN_TOKENS } from "@/lib/design-tokens";
import { buildQueryHref, readQueryString } from "@/lib/query";
import { ROUTES } from "@/lib/routes";
import { validateStayDates, type StayErrors } from "./stay";

export const HOTEL_PAGE_SIZE = DESIGN_TOKENS.DEFAULT_PAGE_SIZE;
export const MAX_GUESTS = 40;
export const MAX_ROOMS = 10;

export type HotelSortKey = "" | "price-asc" | "price-desc" | "rating-desc" | "rating-asc";

export interface HotelSortOption {
  value: HotelSortKey;
  label: string;
}

export const HOTEL_SORT_OPTIONS: HotelSortOption[] = [
  { value: "", label: "Recommended" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "rating-desc", label: "Rating: high to low" },
  { value: "rating-asc", label: "Rating: low to high" },
];

export interface HotelSearchCriteria {
  q: string;
  city: string;
  country: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms: number;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  sort: HotelSortKey;
  page: number;
}

type RawParams = Record<string, string | string[] | undefined>;

function first(raw: string | string[] | undefined): string {
  return readQueryString(raw, 120);
}

function intInRange(raw: string, min: number, max: number): number | undefined {
  if (!/^\d+$/.test(raw)) {
    return undefined;
  }
  const value = Number(raw);
  if (value >= min && value <= max) {
    return value;
  }
  return undefined;
}

function parseSort(sortBy: string, sortOrder: string): HotelSortKey {
  if (sortBy !== "price" && sortBy !== "rating") {
    return "";
  }
  let order = "asc";
  if (sortOrder === "desc") {
    order = "desc";
  }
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

export function buildHotelSearchHref(criteria: HotelSearchCriteria): string {
  let sortBy: string | undefined;
  let sortOrder: string | undefined;
  if (criteria.sort) {
    [sortBy, sortOrder] = criteria.sort.split("-");
  }
  let rooms: number | undefined;
  if (criteria.rooms > 1) {
    rooms = criteria.rooms;
  }
  let page: number | undefined;
  if (criteria.page > 1) {
    page = criteria.page;
  }
  return buildQueryHref(ROUTES.hotels, {
    q: criteria.q,
    city: criteria.city,
    country: criteria.country,
    checkIn: criteria.checkIn,
    checkOut: criteria.checkOut,
    guests: criteria.guests,
    rooms,
    minPrice: criteria.minPrice,
    maxPrice: criteria.maxPrice,
    minRating: criteria.minRating,
    sortBy,
    sortOrder,
    page,
  });
}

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
  needsDates: boolean;
  stay: StayErrors;
  price?: string;
}

export function checkCriteria(criteria: HotelSearchCriteria, today?: string): CriteriaProblems {
  const needsDates = !criteria.checkIn && !criteria.checkOut;
  let stay: StayErrors;
  if (needsDates) {
    stay = {};
  } else {
    stay = validateStayDates(criteria.checkIn, criteria.checkOut, today);
  }
  let price: string | undefined;
  if (
    criteria.minPrice !== undefined &&
    criteria.maxPrice !== undefined &&
    criteria.minPrice > criteria.maxPrice
  ) {
    price = "The minimum price can't be higher than the maximum.";
  }
  return { needsDates, stay, price };
}

export function isSearchable(problems: CriteriaProblems): boolean {
  return !problems.needsDates && !problems.stay.checkIn && !problems.stay.checkOut && !problems.price;
}
