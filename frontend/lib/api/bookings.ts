import { apiFetch, type ApiFetchOptions } from "./client";
import type { CabinType } from "./flights";

export const BOOKING_STATUSES = [
  "Pending Payment",
  "Confirmed",
  "Completed",
  "Cancelled",
  "Expired",
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const BOOKING_STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  ...BOOKING_STATUSES.map((status) => ({ value: status, label: status })),
];

export interface BookingAirport {
  airportId: string;
  iataCode: string;
  /** UTC ISO timestamp */
  timestamp: string;
  /** Airport-local time string, e.g. "2026-12-01T10:00" (GEN-06) */
  localTime: string;
  timeZone: string;
}

export interface BookingSegment {
  flightId: string;
  flightNumber: string;
  airlineName: string;
  departure: BookingAirport;
  arrival: BookingAirport;
  cabinName: CabinType;
  seatPrice: number;
  infantPrice: number;
  seatedPassengers: number;
  infants: number;
  fare: number;
}

export interface BookingPassenger {
  fullName: string;
  dateOfBirth: string;
  type: string;
  passportNumber: string;
  extraBagWeights: number[];
  seats: { segment: number; seat: string }[];
}

export interface PendingFlightChange {
  segmentIndex: number;
  flightId: string;
  amountDue: number;
  paymentIntentId: string;
  paymentStatus: string;
  holdExpiresAt: string;
}

export interface FlightBookingItem {
  id: string;
  reference: string | null;
  status: BookingStatus;
  segments: BookingSegment[];
  passengers: BookingPassenger[];
  fareTotal: number;
  baggageFee: number;
  total: number;
  holdExpiresAt: string | null;
  pendingChange: PendingFlightChange | null;
}

export interface FlightBookingGroupPage {
  items: FlightBookingItem[];
  page: number;
  pageSize: number;
  total: number;
}

export interface FlightBookingListResponse {
  upcoming: FlightBookingGroupPage;
  past: FlightBookingGroupPage;
  cancelled: FlightBookingGroupPage;
}

export interface HotelReservationSummary {
  id: string;
  reference: string;
  hotel: { id: string; name: string } | null;
  rooms: { roomId: string; guests: number }[];
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: { adults: number; children: number; total: number };
  total: number | null;
  status: string;
}

export interface HotelReservationGroupsResponse {
  upcoming: HotelReservationSummary[];
  past: HotelReservationSummary[];
  cancelled: HotelReservationSummary[];
}

/** GET /api/flight-bookings (FLT-25) */
export function listMyFlightBookings(
  params?: { upcomingPage?: number; pastPage?: number; cancelledPage?: number },
  options?: ApiFetchOptions,
) {
  return apiFetch<FlightBookingListResponse>("/flight-bookings", {
    ...options,
    params: params ? { ...params } : undefined,
  });
}

/**
 * GET /api/flight-bookings/:id (FLT-25). Note: `status` arrives in lower case
 * from the backend; use `normalizeBookingStatus` before comparing.
 */
export function getMyFlightBooking(bookingId: string, options?: ApiFetchOptions) {
  return apiFetch<FlightBookingItem>(
    `/flight-bookings/${encodeURIComponent(bookingId)}`,
    { cache: "no-store", ...options },
  );
}

/** GET /api/hotel-bookings (HTL-20) */
export function listMyHotelBookings(options?: ApiFetchOptions) {
  return apiFetch<HotelReservationGroupsResponse>("/hotel-bookings", options);
}

/** Same-origin download URL for GET /api/flight-bookings/:id/e-ticket (FLT-23) */
export function getFlightETicketUrl(bookingId: string): string {
  return `/api/flight-bookings/${encodeURIComponent(bookingId)}/e-ticket`;
}
