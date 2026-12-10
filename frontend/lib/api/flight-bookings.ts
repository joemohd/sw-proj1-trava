/**
 * Flight booking management API client (FLT-23, FLT-25 … FLT-28, PAY-01, PAY-03).
 *
 * Shapes mirror backend/src/flight-bookings (flight-bookings.controller.ts and
 * dto/*.dto.ts). Every amount is integer cents in USD (PAY-04). Airport times
 * arrive as `localTime` + `timeZone` and are shown as-is (GEN-06).
 *
 * Kept apart from flights.ts / bookings.ts so the booking pages
 * (/bookings/flights/**) don't collide with the search & checkout module.
 */
import { apiFetch, type ApiFetchOptions } from "./client";
import {
  cancelFlightBooking,
  getFlightCancellationQuote,
  getFlightETicketUrl,
  getMyFlightBooking,
  listMyFlightBookings,
  type CancelFlightBookingResponse,
  type FlightBookingItem,
  type FlightBookingListResponse,
  type FlightCancellationQuote,
} from "./bookings";
import type { PaymentIntentStatus, Refund } from "./payments";

export {
  cancelFlightBooking,
  getFlightCancellationQuote,
  getFlightETicketUrl,
  getMyFlightBooking,
  listMyFlightBookings,
};
export type {
  CancelFlightBookingResponse,
  FlightBookingItem,
  FlightBookingListResponse,
  FlightCancellationQuote,
};

/** Flight booking groups returned by GET /api/flight-bookings (FLT-25). */
export type FlightBookingGroup = keyof FlightBookingListResponse;

export const FLIGHT_BOOKING_GROUPS: readonly FlightBookingGroup[] = [
  "upcoming",
  "past",
  "cancelled",
];

/** Query keys for each group's independent page (GEN-05). */
export const FLIGHT_BOOKING_PAGE_PARAM: Record<FlightBookingGroup, string> = {
  upcoming: "upcomingPage",
  past: "pastPage",
  cancelled: "cancelledPage",
};

/* ---------------------------------------------------------------------------
 * FLT-28: seat selection
 * ------------------------------------------------------------------------- */

/** One seat for one seated passenger on one segment. */
export interface SeatSelection {
  /** 0 = outbound, 1 = return */
  segmentIndex: number;
  /** Index into booking.passengers (never an infant). */
  passengerIndex: number;
  /** Row number followed by the column letter, e.g. "12A". */
  seat: string;
}

/**
 * PATCH /api/flight-bookings/:id/seat (FLT-28). Sends the batch form so every
 * passenger's seat on a segment moves in one atomic update. 409 = a seat was
 * taken concurrently (or the flight departed).
 */
export function selectFlightSeats(
  bookingId: string,
  seats: SeatSelection[],
  options?: ApiFetchOptions,
) {
  return apiFetch<FlightBookingItem>(
    `/flight-bookings/${encodeURIComponent(bookingId)}/seat`,
    { ...options, method: "PATCH", body: { seats } },
  );
}

/* ---------------------------------------------------------------------------
 * FLT-27: change flight / date
 * ------------------------------------------------------------------------- */

export type ChangeFlightOutcome = "changed" | "payment_required";

/** The fare-difference PaymentIntent (PAY-01). */
export interface ChangeFlightPayment {
  /** Stripe PaymentIntent id (`pi_…`). */
  paymentIntentId: string;
  /** Integer cents */
  amount: number;
  status: PaymentIntentStatus;
  /** Confirm with Stripe Elements; null once paid. */
  clientSecret: string | null;
  lastError: string | null;
  /** UTC; the new seats are released after this. */
  holdExpiresAt: string;
}

export interface ChangeFlightResponse {
  outcome: ChangeFlightOutcome;
  /** New fare minus old fare, integer cents (negative = refund). */
  fareDifference: number;
  booking: FlightBookingItem;
  payment: ChangeFlightPayment | null;
  /** Refunds of a lower fare (PAY-03); empty when none. */
  refunds: Refund[];
  refundError: string | null;
}

/**
 * PATCH /api/flight-bookings/:id/change-flight (FLT-27). Same route, cabin and
 * airline only — the backend re-checks all of it (GEN-13).
 */
export function changeFlight(
  bookingId: string,
  body: { segmentIndex: number; flightId: string },
  options?: ApiFetchOptions,
) {
  return apiFetch<ChangeFlightResponse>(
    `/flight-bookings/${encodeURIComponent(bookingId)}/change-flight`,
    { ...options, method: "PATCH", body },
  );
}

/* ---------------------------------------------------------------------------
 * PAY-03: refund read-back. A paid fare difference (PAY-01) is verified by
 * re-reading the booking: GET /api/flight-bookings/:id checks the pending
 * change's PaymentIntent with Stripe and applies the change once it succeeded.
 * ------------------------------------------------------------------------- */

/** GET /api/refunds/:id (PAY-03) */
export function getFlightRefund(refundId: string, options?: ApiFetchOptions) {
  return apiFetch<Refund>(`/refunds/${encodeURIComponent(refundId)}`, {
    cache: "no-store",
    ...options,
  });
}
