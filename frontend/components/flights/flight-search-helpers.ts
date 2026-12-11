import {
  CABIN_TYPES,
  type CabinType,
  type FlightSortBy,
  type SortOrder,
} from "@/lib/api";

export type FlightSearchQuery = Record<
  string,
  string | string[] | undefined
>;

export interface FlightSearchValues {
  departureAirportId: string;
  arrivalAirportId: string;
  departureDate: string;
  returnDate: string;
  adults: number;
  children: number;
  infants: number;
  cabin: CabinType | "";
  minPrice: number | undefined;
  maxPrice: number | undefined;
  sortBy: FlightSortBy;
  sortOrder: SortOrder;
  page: number;
  selectedOutboundId: string;
  selectedOutboundCabin: CabinType | "";
  selectedOutboundPage: number;
}

export function serializeFlightSearchValues(
  search: FlightSearchValues,
): URLSearchParams {
  const params = new URLSearchParams({
    departureAirportId: search.departureAirportId,
    arrivalAirportId: search.arrivalAirportId,
    departureDate: search.departureDate,
    adults: String(search.adults),
    children: String(search.children),
    infants: String(search.infants),
    page: String(search.page),
    sortBy: search.sortBy,
    sortOrder: search.sortOrder,
  });
  if (search.returnDate) {
    params.set("returnDate", search.returnDate);
  }
  if (search.selectedOutboundId) {
    params.set("selectedOutboundId", search.selectedOutboundId);
    if (search.selectedOutboundCabin) {
      params.set("selectedOutboundCabin", search.selectedOutboundCabin);
    }
    params.set("selectedOutboundPage", String(search.selectedOutboundPage));
  }
  if (search.cabin) {
    params.set("cabin", search.cabin);
  }
  if (search.minPrice !== undefined) {
    params.set("minPrice", String(search.minPrice));
  }
  if (search.maxPrice !== undefined) {
    params.set("maxPrice", String(search.maxPrice));
  }
  return params;
}

export function queryStringValue(
  value: string | string[] | undefined,
): string {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

export function serializeFlightSearchQuery(query: FlightSearchQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) {
      value.forEach((item) => params.append(key, item));
    } else if (value !== undefined) {
      params.append(key, value);
    }
  }
  return params.toString();
}

function positiveInt(value: string, fallback: number): number {
  const parsed = Number(value);
  if (Number.isSafeInteger(parsed) && parsed > 0) {
    return parsed;
  }
  return fallback;
}

function nonNegativeInt(value: string): number | undefined {
  if (!value) {
    return undefined;
  }
  const parsed = Number(value);
  if (Number.isSafeInteger(parsed) && parsed >= 0) {
    return parsed;
  }
  return undefined;
}

function cabinValue(value: string): CabinType | "" {
  return CABIN_TYPES.find((cabin) => cabin === value) ?? "";
}

export function readFlightSearchValues(
  query: FlightSearchQuery,
): FlightSearchValues {
  const returnDate = queryStringValue(query.returnDate);
  const selectedOutboundCabin = cabinValue(
    queryStringValue(query.selectedOutboundCabin),
  );
  const minPrice = nonNegativeInt(queryStringValue(query.minPrice));
  const maxPrice = nonNegativeInt(queryStringValue(query.maxPrice));
  const rawSortBy = queryStringValue(query.sortBy);
  let sortBy: FlightSortBy = "departureTime";
  if (rawSortBy === "duration" || rawSortBy === "departureTime" || rawSortBy === "price") {
    sortBy = rawSortBy;
  }
  const rawSortOrder = queryStringValue(query.sortOrder);
  let sortOrder: SortOrder = "asc";
  if (rawSortOrder === "desc") {
    sortOrder = "desc";
  }

  return {
    departureAirportId: queryStringValue(query.departureAirportId),
    arrivalAirportId: queryStringValue(query.arrivalAirportId),
    departureDate: queryStringValue(query.departureDate),
    returnDate,
    adults: positiveInt(queryStringValue(query.adults), 1),
    children: nonNegativeInt(queryStringValue(query.children)) ?? 0,
    infants: nonNegativeInt(queryStringValue(query.infants)) ?? 0,
    cabin: cabinValue(queryStringValue(query.cabin)),
    minPrice,
    maxPrice,
    sortBy,
    sortOrder,
    page: positiveInt(queryStringValue(query.page), 1),
    selectedOutboundId: queryStringValue(query.selectedOutboundId),
    selectedOutboundCabin,
    selectedOutboundPage: positiveInt(
      queryStringValue(query.selectedOutboundPage),
      1,
    ),
  };
}

interface NamedLocation {
  name: string;
}

interface AirportChoice {
  name: string;
  city: NamedLocation | null;
  country: NamedLocation | null;
}

function formatAirportChoice(airport: AirportChoice): string {
  const location = [airport.city?.name, airport.country?.name]
    .filter(Boolean)
    .join(", ");
  if (location) {
    return `${airport.name} · ${location}`;
  }
  return airport.name;
}
