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

export type FlightBookingGroup = keyof FlightBookingListResponse;

export const FLIGHT_BOOKING_GROUPS: readonly FlightBookingGroup[] = [
  "upcoming",
  "past",
  "cancelled",
];

export const FLIGHT_BOOKING_PAGE_PARAM: Record<FlightBookingGroup, string> = {
  upcoming: "upcomingPage",
  past: "pastPage",
  cancelled: "cancelledPage",
};

export interface SeatSelection {
  segmentIndex: number;
  passengerIndex: number;
  seat: string;
}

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

type ChangeFlightOutcome = "changed" | "payment_required";

interface ChangeFlightPayment {
  paymentIntentId: string;
  amount: number;
  status: PaymentIntentStatus;
  clientSecret: string | null;
  lastError: string | null;
  holdExpiresAt: string;
}

export interface ChangeFlightResponse {
  outcome: ChangeFlightOutcome;
  fareDifference: number;
  booking: FlightBookingItem;
  payment: ChangeFlightPayment | null;
  refunds: Refund[];
  refundError: string | null;
}

export interface ChangeFlightPayload {
  segmentIndex: number;
  flightId: string;
}

export function changeFlight(
  bookingId: string,
  body: ChangeFlightPayload,
  options?: ApiFetchOptions,
) {
  return apiFetch<ChangeFlightResponse>(
    `/flight-bookings/${encodeURIComponent(bookingId)}/change-flight`,
    { ...options, method: "PATCH", body },
  );
}

function getFlightRefund(refundId: string, options?: ApiFetchOptions) {
  return apiFetch<Refund>(`/refunds/${encodeURIComponent(refundId)}`, {
    cache: "no-store",
    ...options,
  });
}
