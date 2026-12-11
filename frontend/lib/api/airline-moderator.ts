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

interface ModeratorFlightStop {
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

interface FlightManifestPassenger {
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

interface FlightBookingsReportCabin {
  name: CabinType;
  seatCount: number;
  availableSeats: number;
}

export interface FlightBookingsReport {
  flightId: string;
  cabins: FlightBookingsReportCabin[];
  items: FlightManifestBooking[];
  affectedBookingCount?: number;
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

export function getMyAirline(
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<MyAirlineProfile> {
  return apiFetch<MyAirlineProfile>("/airlines/mine", {
    signal: options?.signal,
  });
}

export function updateAirlineProfile(
  airlineId: string,
  payload: UpdateAirlinePayload,
): Promise<MyAirlineProfile> {
  return apiFetch<MyAirlineProfile>(`/airlines/${airlineId}`, {
    method: "PATCH",
    body: payload,
  });
}

export interface ListMyFlightsParams {
  page?: number;
  status?: FlightStatus;
}

export function listMyFlights(
  params?: ListMyFlightsParams,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<ModeratorFlightsPage> {
  return apiFetch<ModeratorFlightsPage>("/flights/mine", {
    params: params as ApiFetchOptions["params"],
    signal: options?.signal,
  });
}

export function getMyFlightById(
  flightId: string,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<ModeratorFlightItem> {
  return apiFetch<ModeratorFlightItem>(`/flights/mine/${flightId}`, {
    signal: options?.signal,
  });
}

export function createFlight(payload: CreateFlightPayload) {
  return apiFetch<ModeratorFlightItem>("/flights", {
    method: "POST",
    body: payload,
  });
}

export function updateFlightSchedule(
  flightId: string,
  payload: UpdateFlightPayload,
) {
  return apiFetch<ModeratorFlightItem>(`/flights/${flightId}`, {
    method: "PATCH",
    body: payload,
  });
}

export function cancelFlight(flightId: string) {
  return apiFetch<ModeratorFlightItem>(`/flights/${flightId}/cancel`, {
    method: "POST",
  });
}

export function addFlightCabin(flightId: string, payload: CreateCabinPayload) {
  return apiFetch<ModeratorFlightItem>(`/flights/${flightId}/cabins`, {
    method: "POST",
    body: payload,
  });
}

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

export function getFlightPassengersExportUrl(flightId: string): string {
  return `/api/flights/${flightId}/passengers/export`;
}

export function getAirlineBaggagePolicy(
  airlineId: string,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<AirlineBaggagePolicy> {
  return apiFetch<AirlineBaggagePolicy>(
    `/airlines/${airlineId}/baggage-policy`,
    { signal: options?.signal },
  );
}

export interface UpdateAirlineBaggagePolicyPayload {
  priceExtraBag: number;
  maxExtraBagCount: number;
}

export function updateAirlineBaggagePolicy(
  airlineId: string,
  payload: UpdateAirlineBaggagePolicyPayload,
): Promise<AirlineBaggagePolicy> {
  return apiFetch<AirlineBaggagePolicy>(
    `/airlines/${airlineId}/baggage-policy`,
    {
      method: "PUT",
      body: payload,
    },
  );
}

export function getAirlineCancellationPolicy(
  airlineId: string,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<AirlineCancellationPolicy> {
  return apiFetch<AirlineCancellationPolicy>(
    `/airlines/${airlineId}/cancellation-policy`,
    { signal: options?.signal },
  );
}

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
