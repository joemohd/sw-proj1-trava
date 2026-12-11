import { apiFetch, type ApiFetchOptions } from "./client";
import type { FlightBookingItem } from "./bookings";

export const CABIN_TYPES = [
  "Economy",
  "Premium Economy",
  "Business",
  "First",
] as const;

/** Mirrors the backend booking request bounds (FLT-19). */
export const MAX_PASSENGERS_PER_BOOKING = 9;
export const MAX_EXTRA_BAGS_PER_PASSENGER = 10;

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

interface FlightStop {
  airportId: string;
  iataCode: string;
  airportName: string;
  timestamp: string;
  localTime: string;
  timeZone: string;
}

interface FlightCabinSummary {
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

export interface FlightDetailsSeat {
  row: number;
  column: string;
  type: "window" | "middle" | "aisle";
  availability: "available" | "held" | "booked" | "blocked";
}

interface FlightDetailsCabin {
  name: CabinType;
  seatPrice: number;
  freeBagCount: number;
  freeBagWeight: number;
  seatCount: number;
  availableSeats: number;
  seats: FlightDetailsSeat[];
}

interface FlightCancellationTier {
  daysBeforeDeparture: number;
  refundPercentage: number;
}

export interface FlightDetailsResponse {
  id: string;
  airline: FlightSearchItem["airline"];
  number: string;
  status: string;
  departure: FlightStop;
  arrival: FlightStop;
  durationMinutes: number;
  maxBagWeight: number;
  cabins: FlightDetailsCabin[];
  baggagePolicy: {
    priceExtraBag: number;
    maxExtraBagCount: number;
  };
  cancellationPolicy: FlightCancellationTier[];
}

export interface CreateFlightBookingPayload {
  segments: { flightId: string; cabinName: CabinType }[];
  passengers: {
    fullName: string;
    dateOfBirth: string;
    passportNumber: string;
    extraBagWeights: number[];
  }[];
}

interface FlightLegPage {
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

export function listUpcomingFlights(
  params: Omit<SearchFlightsParams, "departureAirportId" | "arrivalAirportId" | "departureDate" | "returnDate" | "passengers">,
  options?: ApiFetchOptions,
) {
  return apiFetch<SearchFlightsResponse>("/flights/upcoming", { ...options, params });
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
  return apiFetch<FlightDetailsResponse>(
    `/flights/${encodeURIComponent(flightId)}`,
    options,
  );
}

/** POST /api/flight-bookings (FLT-19, FLT-21, FLT-22) */
export function createFlightBooking(
  body: CreateFlightBookingPayload,
  options?: ApiFetchOptions,
) {
  return apiFetch<FlightBookingItem>("/flight-bookings", {
    ...options,
    method: "POST",
    body,
  });
}

/** GET /api/flight-bookings/:id (FLT-21, PAY-01) */
function getFlightBooking(
  bookingId: string,
  options?: ApiFetchOptions,
) {
  return apiFetch<FlightBookingItem>(
    `/flight-bookings/${encodeURIComponent(bookingId)}`,
    options,
  );
}
