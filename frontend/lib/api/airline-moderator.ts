import { apiFetch, type ApiFetchOptions } from "./client";
import type { CabinType } from "./flights";
import type { ProviderStatus } from "./admin";

export type FlightStatus = "scheduled" | "cancelled" | "departed";

export interface MyAirlineProfile {
  id: string;
  name: string;
  iataCode: string;
  logoUrl: string;
  status: ProviderStatus;
}

export interface UpdateAirlinePayload {
  name?: string;
  iataCode?: string;
  logoUrl?: string;
}

export interface ModeratorFlightStop {
  airportId: string;
  iataCode: string;
  airportName: string;
  timestamp: string;
  localTime: string;
  timeZone: string;
}

export interface ModeratorCabinSummary {
  name: CabinType;
  seatPrice: number;
  freeBagCount?: number;
  freeBagWeight: number;
  seatCount: number;
  availableSeats: number;
  firstRow: number | null;
  lastRow: number | null;
  layout: string | null;
}

export interface ModeratorFlightItem {
  id: string;
  airlineId: string;
  number: string;
  status: FlightStatus;
  departure: ModeratorFlightStop;
  arrival: ModeratorFlightStop;
  maxBagWeight: number;
  cabins: ModeratorCabinSummary[];
}

export interface ModeratorFlightsPage {
  items: ModeratorFlightItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface CreateCabinPayload {
  name: CabinType;
  seatPrice: number;
  seatCount?: number;
  freeBagCount?: number;
  freeBagWeight: number;
  firstRow: number;
  lastRow: number;
  layout: string;
}

export interface CreateFlightPayload {
  airlineId: string;
  number: string;
  departureAirportId: string;
  departureLocalTime: string;
  arrivalAirportId: string;
  arrivalLocalTime: string;
  maxBagWeight: number;
  cabins: CreateCabinPayload[];
}

export interface UpdateFlightPayload {
  departureAirportId?: string;
  departureLocalTime?: string;
  arrivalAirportId?: string;
  arrivalLocalTime?: string;
}

export interface UpdateCabinPayload {
  seatPrice?: number;
  firstRow?: number;
  lastRow?: number;
}

export interface FlightManifestPassenger {
  fullName: string;
  type: string;
  seat: string | null;
  extraBagWeights: number[];
}

export interface FlightManifestBooking {
  id: string;
  reference: string;
  status: string;
  cabinName: CabinType;
  passengers: FlightManifestPassenger[];
}

export interface FlightBookingsReport {
  flightId: string;
  cabins: { name: CabinType; seatCount: number; availableSeats: number }[];
  items: FlightManifestBooking[];
  page: number;
  pageSize: number;
  total: number;
}

export interface AirlineBaggagePolicy {
  airlineId: string;
  priceExtraBag: number;
  maxExtraBagCount: number;
}

export interface AirlineCancellationTier {
  daysBeforeDeparture: number;
  refundPercentage: number;
}

export interface AirlineCancellationPolicy {
  airlineId: string;
  tiers: AirlineCancellationTier[];
}

// FLT-01, ACC-11
export function getMyAirline(
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<MyAirlineProfile> {
  return apiFetch<MyAirlineProfile>("/airlines/mine", {
    signal: options?.signal,
  });
}

// FLT-01
export function updateAirlineProfile(
  airlineId: string,
  payload: UpdateAirlinePayload,
): Promise<MyAirlineProfile> {
  return apiFetch<MyAirlineProfile>(`/airlines/${airlineId}`, {
    method: "PATCH",
    body: payload,
  });
}

// FLT-03, FLT-30, GEN-05
export function listMyFlights(
  params?: { page?: number; status?: FlightStatus },
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<ModeratorFlightsPage> {
  return apiFetch<ModeratorFlightsPage>("/flights/mine", {
    params,
    signal: options?.signal,
  });
}

// FLT-05, FLT-29, FLT-30
export function getMyFlightById(
  flightId: string,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<ModeratorFlightItem> {
  return apiFetch<ModeratorFlightItem>(`/flights/mine/${flightId}`, {
    signal: options?.signal,
  });
}

// FLT-03, FLT-04
export function createFlight(payload: CreateFlightPayload) {
  return apiFetch<ModeratorFlightItem>("/flights", {
    method: "POST",
    body: payload,
  });
}

// FLT-05
export function updateFlightSchedule(
  flightId: string,
  payload: UpdateFlightPayload,
) {
  return apiFetch<ModeratorFlightItem>(`/flights/${flightId}`, {
    method: "PATCH",
    body: payload,
  });
}

// FLT-06
export function cancelFlight(flightId: string) {
  return apiFetch<ModeratorFlightItem>(`/flights/${flightId}/cancel`, {
    method: "POST",
  });
}

// FLT-04
export function addFlightCabin(flightId: string, payload: CreateCabinPayload) {
  return apiFetch<ModeratorFlightItem>(`/flights/${flightId}/cabins`, {
    method: "POST",
    body: payload,
  });
}

// FLT-05
export function updateFlightCabin(
  flightId: string,
  cabinName: CabinType,
  payload: UpdateCabinPayload,
) {
  return apiFetch<ModeratorFlightItem>(
    `/flights/${flightId}/cabins/${encodeURIComponent(cabinName)}`,
    {
      method: "PATCH",
      body: payload,
    },
  );
}

// FLT-29
export function listFlightBookings(
  flightId: string,
  page = 1,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<FlightBookingsReport> {
  return apiFetch<FlightBookingsReport>(`/flights/${flightId}/bookings`, {
    params: { page },
    signal: options?.signal,
  });
}

// FLT-29
export function getFlightPassengersExportUrl(flightId: string): string {
  return `/api/flights/${flightId}/passengers/export`;
}

// FLT-08
export function getAirlineBaggagePolicy(
  airlineId: string,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<AirlineBaggagePolicy> {
  return apiFetch<AirlineBaggagePolicy>(
    `/airlines/${airlineId}/baggage-policy`,
    { signal: options?.signal },
  );
}

// FLT-08
export function updateAirlineBaggagePolicy(
  airlineId: string,
  payload: { priceExtraBag: number; maxExtraBagCount: number },
): Promise<AirlineBaggagePolicy> {
  return apiFetch<AirlineBaggagePolicy>(
    `/airlines/${airlineId}/baggage-policy`,
    {
      method: "PUT",
      body: payload,
    },
  );
}

// FLT-09
export function getAirlineCancellationPolicy(
  airlineId: string,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<AirlineCancellationPolicy> {
  return apiFetch<AirlineCancellationPolicy>(
    `/airlines/${airlineId}/cancellation-policy`,
    { signal: options?.signal },
  );
}

// FLT-09
export function updateAirlineCancellationPolicy(
  airlineId: string,
  tiers: AirlineCancellationTier[],
): Promise<AirlineCancellationPolicy> {
  return apiFetch<AirlineCancellationPolicy>(
    `/airlines/${airlineId}/cancellation-policy`,
    {
      method: "PUT",
      body: { tiers },
    },
  );
}
