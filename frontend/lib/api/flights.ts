import { apiFetch, type ApiFetchOptions } from "./client";
import type { FlightBookingItem } from "./bookings";

export const CABIN_TYPES = [
  "Economy",
  "Premium Economy",
  "Business",
  "First",
] as const;

export const MAX_PASSENGERS_PER_BOOKING = 9;
export const MAX_EXTRA_BAGS_PER_PASSENGER = 10;

export type CabinType = (typeof CABIN_TYPES)[number];
export type FlightSortBy = "price" | "duration" | "departureTime";
export type SortOrder = "asc" | "desc";

interface AirportCity {
  id: string;
  name: string;
}

interface AirportCountry {
  id: string;
  code: string;
  name: string;
}

export interface AirportItem {
  id: string;
  iataCode: string;
  name: string;
  city: AirportCity | null;
  country: AirportCountry | null;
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

interface FlightAirlineSummary {
  id: string;
  name: string;
  iataCode: string;
  logoUrl: string | null;
}

export interface FlightSearchItem {
  id: string;
  airline: FlightAirlineSummary;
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

interface FlightBaggagePolicy {
  priceExtraBag: number;
  maxExtraBagCount: number;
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
  baggagePolicy: FlightBaggagePolicy;
  cancellationPolicy: FlightCancellationTier[];
}

interface CreateFlightBookingSegment {
  flightId: string;
  cabinName: CabinType;
  seats?: string[];
}

interface CreateFlightBookingPassenger {
  fullName: string;
  dateOfBirth: string;
  passportNumber: string;
  extraBagWeights: number[];
}

export interface CreateFlightBookingPayload {
  segments: CreateFlightBookingSegment[];
  passengers: CreateFlightBookingPassenger[];
}

interface FlightLegPage {
  items: FlightSearchItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

interface SearchFlightsPassengers {
  adults: number;
  children: number;
  infants: number;
  seatsRequired: number;
}

export interface SearchFlightsResponse {
  tripType: "one-way" | "round-trip";
  passengers: SearchFlightsPassengers;
  outbound: FlightLegPage;
  return: FlightLegPage | null;
  message: string | null;
}

export function listAirports(
  params?: ListAirportsParams,
  options?: ApiFetchOptions,
) {
  let queryParams: ApiFetchOptions["params"];
  if (params) {
    queryParams = { ...params };
  }
  return apiFetch<AirportListResponse>("/airports", {
    ...options,
    params: queryParams,
  });
}

export async function listAllAirports(
  options?: ApiFetchOptions,
): Promise<AirportItem[]> {
  const first = await listAirports({ page: 1 }, options);
  const totalPages = Math.min(
    Math.max(1, Math.ceil(first.total / Math.max(1, first.pageSize))),
    20,
  );
  if (totalPages <= 1) {
    return first.items;
  }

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

export function searchFlights(
  params: SearchFlightsParams,
  options?: ApiFetchOptions,
) {
  return apiFetch<SearchFlightsResponse>("/flights/search", {
    ...options,
    params: { ...params },
  });
}

export function getFlightDetails(flightId: string, options?: ApiFetchOptions) {
  return apiFetch<FlightDetailsResponse>(
    `/flights/${encodeURIComponent(flightId)}`,
    options,
  );
}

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

function getFlightBooking(
  bookingId: string,
  options?: ApiFetchOptions,
) {
  return apiFetch<FlightBookingItem>(
    `/flight-bookings/${encodeURIComponent(bookingId)}`,
    options,
  );
}
