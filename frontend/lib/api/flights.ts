import { apiFetch, type ApiFetchOptions } from "./client";

export const CABIN_TYPES = [
  "Economy",
  "Premium Economy",
  "Business",
  "First",
] as const;

export type CabinType = (typeof CABIN_TYPES)[number];
export type FlightSortBy = "price" | "duration" | "departureTime";
export type SortOrder = "asc" | "desc";

export interface AirportItem {
  id: string;
  iataCode: string;
  name: string;
  city: { id: string; name: string } | null;
  country: { id: string; code: string; name: string } | null;
  timeZone: string | null;
}

export interface AirportListResponse {
  items: AirportItem[];
  page: number;
  pageSize: number;
  total: number;
}

export interface ListAirportsParams {
  search?: string;
  page?: number;
}

export interface SearchFlightsParams {
  departureAirportId: string;
  arrivalAirportId: string;
  departureDate: string;
  returnDate?: string;
  passengers?: number;
  adults?: number;
  children?: number;
  infants?: number;
  cabin?: CabinType;
  minPrice?: number;
  maxPrice?: number;
  sortBy?: FlightSortBy;
  sortOrder?: SortOrder;
  page?: number;
}

export interface FlightStop {
  airportId: string;
  iataCode: string;
  airportName: string;
  timestamp: string;
  localTime: string;
  timeZone: string;
}

export interface FlightCabinSummary {
  name: CabinType;
  seatPrice: number;
  freeBagWeight: number;
  seatCount: number;
  availableSeats: number;
  totalFare: number;
}

export interface FlightSearchItem {
  id: string;
  airline: {
    id: string;
    name: string;
    iataCode: string;
    logoUrl: string | null;
  };
  number: string;
  status: string;
  departure: FlightStop;
  arrival: FlightStop;
  durationMinutes: number;
  maxBagWeight: number;
  lowestSeatPrice: number;
  lowestTotalFare: number;
  cabins: FlightCabinSummary[];
}

export interface FlightLegPage {
  items: FlightSearchItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface SearchFlightsResponse {
  tripType: "one-way" | "round-trip";
  passengers: {
    adults: number;
    children: number;
    infants: number;
    seatsRequired: number;
  };
  outbound: FlightLegPage;
  return: FlightLegPage | null;
  message: string | null;
}

/** GET /api/airports (FLT-02) */
export function listAirports(
  params?: ListAirportsParams,
  options?: ApiFetchOptions,
) {
  return apiFetch<AirportListResponse>("/airports", {
    ...options,
    params: params ? { ...params } : undefined,
  });
}

/** Fetches all predefined airports across paginated responses (FLT-02). */
export async function listAllAirports(
  options?: ApiFetchOptions,
): Promise<AirportItem[]> {
  const first = await listAirports({ page: 1 }, options);
  const totalPages = Math.min(
    Math.max(1, Math.ceil(first.total / Math.max(1, first.pageSize))),
    20,
  );
  if (totalPages <= 1) return first.items;

  const rest = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, i) =>
      listAirports({ page: i + 2 }, options),
    ),
  );
  return first.items.concat(...rest.map((r) => r.items));
}

/** GET /api/flights/search (FLT-11, FLT-12, FLT-15) */
export function searchFlights(
  params: SearchFlightsParams,
  options?: ApiFetchOptions,
) {
  return apiFetch<SearchFlightsResponse>("/flights/search", {
    ...options,
    params: { ...params },
  });
}

/** GET /api/flights/:id (FLT-17) */
export function getFlightDetails(flightId: string, options?: ApiFetchOptions) {
  return apiFetch<FlightSearchItem>(`/flights/${encodeURIComponent(flightId)}`, options);
}
