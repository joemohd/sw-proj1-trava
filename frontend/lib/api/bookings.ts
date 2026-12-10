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

/**
 * One booked room. Everything after `guests` comes from the additive backend
 * fields (PR #52, fix/HTL-hotels-backend-gaps) and is optional until it merges.
 */
export interface HotelReservationRoom {
  roomId: string;
  guests: number;
  number?: number | null;
  type?: string | null;
  /** Integer cents, at booking time */
  pricePerNight?: number | null;
  adults?: number;
  childAges?: number[];
  /** nights × pricePerNight, integer cents */
  price?: number | null;
}

export interface HotelReservationSummary {
  id: string;
  reference: string;
  hotel: { id: string; name: string } | null;
  rooms: HotelReservationRoom[];
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: { adults: number; children: number; total: number };
  total: number | null;
  status: string;
  /** HTL-18: when an unpaid hold lapses (optional: backend PR #52). */
  holdExpiresAt?: string | null;
}

export interface HotelReservationGroupsResponse {
  /** HTL-18: holds still inside their 10 minutes (optional: backend PR #52). */
  pendingPayment?: HotelReservationSummary[];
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

/** GET /api/flight-bookings/:id/cancellation response (FLT-26). */
export interface FlightCancellationQuote {
  bookingId: string;
  cancellable: boolean;
  reason: string | null;
  /** Integer cents */
  totalPaid: number;
  daysBeforeDeparture: number;
  refundPercentage: number;
  /** Integer cents */
  refundAmount: number;
}

/** POST /api/flight-bookings/:id/cancel response (FLT-26, PAY-03). */
export interface CancelFlightBookingResponse {
  booking: FlightBookingItem;
  refundPercentage: number;
  /** Integer cents */
  refundAmount: number;
  refund: HotelRefundRecord | null;
  refundError: string | null;
}

/** GET /api/flight-bookings/:id/cancellation (FLT-26) */
export function getFlightCancellationQuote(
  bookingId: string,
  options?: ApiFetchOptions,
) {
  return apiFetch<FlightCancellationQuote>(
    `/flight-bookings/${encodeURIComponent(bookingId)}/cancellation`,
    { cache: "no-store", ...options },
  );
}

/** POST /api/flight-bookings/:id/cancel (FLT-26, PAY-03) */
export function cancelFlightBooking(
  bookingId: string,
  options?: ApiFetchOptions,
) {
  return apiFetch<CancelFlightBookingResponse>(
    `/flight-bookings/${encodeURIComponent(bookingId)}/cancel`,
    { ...options, method: "POST" },
  );
}

/* ---------------------------------------------------------------------------
 * Guest hotel reservations (HTL-16 … HTL-23)
 * Shapes mirror backend/src/hotel-bookings (hotel-booking.service.ts,
 * hotel-bookings.service.ts, reviews.controller.ts). Money is integer cents.
 * ------------------------------------------------------------------------- */

/**
 * Maps the backend's lowercase status ("pending payment", "confirmed", …) to
 * the Title Case display values in BOOKING_STATUSES (GEN-11).
 * Returns null for anything unrecognised.
 */
export function normalizeHotelStatus(status: string | null | undefined): BookingStatus | null {
  if (!status) return null;
  const key = status.trim().toLowerCase();
  return BOOKING_STATUSES.find((value) => value.toLowerCase() === key) ?? null;
}

export interface HotelBookingRoomRequest {
  roomId: string;
  /** 0–20; at least one adult across the whole reservation (HTL-16). */
  adults: number;
  /** Each 0–17. */
  childAges?: number[];
}

export interface CreateHotelBookingPayload {
  hotelId: string;
  /** YYYY-MM-DD */
  checkIn: string;
  /** YYYY-MM-DD */
  checkOut: string;
  /** 1–10 rooms in the same hotel (HTL-15). */
  rooms: HotelBookingRoomRequest[];
}

/** POST /api/hotel-bookings response — the 10-minute hold (HTL-18). */
export interface CreatedHotelBooking {
  id: string;
  status: string;
  hotel: { id: string; name: string };
  /** YYYY-MM-DD */
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: {
    roomId: string;
    number: number;
    type: string | null;
    pricePerNight: number;
    adults: number;
    childAges: number[];
    /** pricePerNight × nights, cents */
    price: number;
  }[];
  adults: number;
  children: number;
  total: number;
  /** ISO timestamp when the hold lapses. */
  holdExpiresAt: string;
}

export interface HotelReviewReply {
  text: string;
  moderatorId?: string;
  repliedAt: string;
}

export interface MyHotelReview {
  id: string;
  bookingId: string;
  rating: number;
  comment: string | null;
  reply: HotelReviewReply | null;
}

export interface HotelBookingPayment {
  paymentIntentId: string;
  amount: number;
  currency: string;
  status: string;
  lastError: string | null;
}

/** A refund record, as GET /api/refunds/:id returns it (PAY-03). */
export interface HotelRefundRecord {
  id: string;
  bookingType: "hotel" | "flight";
  bookingId: string;
  /** Integer cents */
  amount: number;
  currency: string;
  status: "Pending" | "Refunded" | "Failed";
  stripeStatus?: string | null;
  failureReason: string | null;
  createdAt: string;
}

/** GET /api/hotel-bookings/:id (HTL-20). */
export interface HotelReservationDetail extends HotelReservationSummary {
  policiesAcceptedAt: string | null;
  payment: HotelBookingPayment | null;
  review: MyHotelReview | null;
  /** PAY-03: the cancellation refund (optional: backend PR #52). */
  refund?: HotelRefundRecord | null;
}

export type HotelRefundStatus = "Pending" | "Refunded" | "Failed" | "none";

/** POST /api/hotel-bookings/:id/cancel response (HTL-21, PAY-03). */
export interface CancelHotelBookingResponse {
  id: string;
  status: string;
  refund: {
    /** Refund record id for GET /api/refunds/:id; null when no refund was issued. */
    id: string | null;
    percent: number;
    amount: number;
    currency: string;
    status: HotelRefundStatus;
    error: string | null;
  };
}

export interface HotelReviewPayload {
  /** Integer 1–5 */
  rating: number;
  /** Up to 1000 characters */
  comment?: string;
}

/** POST /api/hotel-bookings (HTL-16, HTL-18) — 403 unverified email (ACC-02), 409 room taken */
export function createHotelBooking(payload: CreateHotelBookingPayload, options?: ApiFetchOptions) {
  return apiFetch<CreatedHotelBooking>("/hotel-bookings", {
    ...options,
    method: "POST",
    body: payload,
  });
}

/** GET /api/hotel-bookings/:id (HTL-20) — 404 for other users' bookings */
export function getMyHotelBooking(bookingId: string, options?: ApiFetchOptions) {
  return apiFetch<HotelReservationDetail>(
    `/hotel-bookings/${encodeURIComponent(bookingId)}`,
    { cache: "no-store", ...options },
  );
}

/** POST /api/hotel-bookings/:id/cancel (HTL-21, PAY-03) — whole reservation only */
export function cancelHotelBooking(bookingId: string, options?: ApiFetchOptions) {
  return apiFetch<CancelHotelBookingResponse>(
    `/hotel-bookings/${encodeURIComponent(bookingId)}/cancel`,
    { ...options, method: "POST" },
  );
}

/** POST /api/hotel-bookings/:id/review (HTL-23) — completed stays only, 409 if already reviewed */
export function submitHotelReview(
  bookingId: string,
  payload: HotelReviewPayload,
  options?: ApiFetchOptions,
) {
  return apiFetch<MyHotelReview>(
    `/hotel-bookings/${encodeURIComponent(bookingId)}/review`,
    { ...options, method: "POST", body: payload },
  );
}

/** PATCH /api/reviews/:id (HTL-23) — at least one field required */
export function updateReview(
  reviewId: string,
  payload: Partial<HotelReviewPayload>,
  options?: ApiFetchOptions,
) {
  return apiFetch<MyHotelReview>(`/reviews/${encodeURIComponent(reviewId)}`, {
    ...options,
    method: "PATCH",
    body: payload,
  });
}

/** DELETE /api/reviews/:id (HTL-23, GEN-03) */
export function deleteReview(reviewId: string, options?: ApiFetchOptions) {
  return apiFetch<{ deleted: true }>(`/reviews/${encodeURIComponent(reviewId)}`, {
    ...options,
    method: "DELETE",
  });
}
