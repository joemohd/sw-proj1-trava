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

interface BookingAirport {
  airportId: string;
  iataCode: string;
  timestamp: string;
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

interface BookingPassengerSeat {
  segment: number;
  seat: string;
}

export interface BookingPassenger {
  fullName: string;
  dateOfBirth: string;
  type: string;
  passportNumber: string;
  extraBagWeights: number[];
  seats: BookingPassengerSeat[];
}

interface PendingFlightChange {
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

interface FlightBookingGroupPage {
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

export interface HotelReservationRoom {
  roomId: string;
  guests: number;
  number?: number | null;
  type?: string | null;
  pricePerNight?: number | null;
  adults?: number;
  childAges?: number[];
  price?: number | null;
}

interface BookingHotelRef {
  id: string;
  name: string;
}

interface HotelReservationGuests {
  adults: number;
  children: number;
  total: number;
}

export interface HotelReservationSummary {
  id: string;
  reference: string;
  hotel: BookingHotelRef | null;
  rooms: HotelReservationRoom[];
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: HotelReservationGuests;
  total: number | null;
  status: string;
  holdExpiresAt?: string | null;
}

export interface HotelReservationGroupsResponse {
  pendingPayment?: HotelReservationSummary[];
  upcoming: HotelReservationSummary[];
  past: HotelReservationSummary[];
  cancelled: HotelReservationSummary[];
}

export interface ListMyFlightBookingsParams {
  upcomingPage?: number;
  pastPage?: number;
  cancelledPage?: number;
}

export function listMyFlightBookings(
  params?: ListMyFlightBookingsParams,
  options?: ApiFetchOptions,
) {
  let queryParams: ApiFetchOptions["params"];
  if (params) {
    queryParams = { ...params };
  }
  return apiFetch<FlightBookingListResponse>("/flight-bookings", {
    ...options,
    params: queryParams,
  });
}

export function getMyFlightBooking(bookingId: string, options?: ApiFetchOptions) {
  return apiFetch<FlightBookingItem>(
    `/flight-bookings/${encodeURIComponent(bookingId)}`,
    { cache: "no-store", ...options },
  );
}

export function listMyHotelBookings(options?: ApiFetchOptions) {
  return apiFetch<HotelReservationGroupsResponse>("/hotel-bookings", options);
}

export function getFlightETicketUrl(bookingId: string): string {
  return `/api/flight-bookings/${encodeURIComponent(bookingId)}/e-ticket`;
}

export interface FlightCancellationQuote {
  bookingId: string;
  cancellable: boolean;
  reason: string | null;
  totalPaid: number;
  daysBeforeDeparture: number;
  refundPercentage: number;
  refundAmount: number;
}

export interface CancelFlightBookingResponse {
  booking: FlightBookingItem;
  refundPercentage: number;
  refundAmount: number;
  refund: HotelRefundRecord | null;
  refundError: string | null;
}

export function getFlightCancellationQuote(
  bookingId: string,
  options?: ApiFetchOptions,
) {
  return apiFetch<FlightCancellationQuote>(
    `/flight-bookings/${encodeURIComponent(bookingId)}/cancellation`,
    { cache: "no-store", ...options },
  );
}

export function cancelFlightBooking(
  bookingId: string,
  options?: ApiFetchOptions,
) {
  return apiFetch<CancelFlightBookingResponse>(
    `/flight-bookings/${encodeURIComponent(bookingId)}/cancel`,
    { ...options, method: "POST" },
  );
}

export function normalizeHotelStatus(status: string | null | undefined): BookingStatus | null {
  if (!status) {
    return null;
  }
  const key = status.trim().toLowerCase();
  return BOOKING_STATUSES.find((value) => value.toLowerCase() === key) ?? null;
}

interface HotelBookingRoomRequest {
  roomId: string;
  adults: number;
  childAges?: number[];
}

export interface CreateHotelBookingPayload {
  hotelId: string;
  checkIn: string;
  checkOut: string;
  rooms: HotelBookingRoomRequest[];
}

interface CreatedHotelBookingRoom {
  roomId: string;
  number: number;
  type: string | null;
  pricePerNight: number;
  adults: number;
  childAges: number[];
  price: number;
}

export interface CreatedHotelBooking {
  id: string;
  status: string;
  hotel: BookingHotelRef;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: CreatedHotelBookingRoom[];
  adults: number;
  children: number;
  total: number;
  holdExpiresAt: string;
}

interface HotelReviewReply {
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

interface HotelBookingPayment {
  paymentIntentId: string;
  amount: number;
  currency: string;
  status: string;
  lastError: string | null;
}

interface HotelRefundRecord {
  id: string;
  bookingType: "hotel" | "flight";
  bookingId: string;
  amount: number;
  currency: string;
  status: "Pending" | "Refunded" | "Failed";
  stripeStatus?: string | null;
  failureReason: string | null;
  createdAt: string;
}

export interface HotelReservationDetail extends HotelReservationSummary {
  policiesAcceptedAt: string | null;
  payment: HotelBookingPayment | null;
  review: MyHotelReview | null;
  refund?: HotelRefundRecord | null;
  cancellationRefund?: CancelHotelBookingResponse["refund"] | null;
}

type HotelRefundStatus = "Pending" | "Refunded" | "Failed" | "none";

interface CancelHotelBookingRefund {
  id: string | null;
  percent: number;
  amount: number;
  currency: string;
  status: HotelRefundStatus;
  error: string | null;
}

export interface CancelHotelBookingResponse {
  id: string;
  status: string;
  refund: CancelHotelBookingRefund;
}

export interface HotelReviewPayload {
  rating: number;
  comment?: string;
}

export function createHotelBooking(payload: CreateHotelBookingPayload, options?: ApiFetchOptions) {
  return apiFetch<CreatedHotelBooking>("/hotel-bookings", {
    ...options,
    method: "POST",
    body: payload,
  });
}

export function getMyHotelBooking(bookingId: string, options?: ApiFetchOptions) {
  return apiFetch<HotelReservationDetail>(
    `/hotel-bookings/${encodeURIComponent(bookingId)}`,
    { cache: "no-store", ...options },
  );
}

export function cancelHotelBooking(bookingId: string, options?: ApiFetchOptions) {
  return apiFetch<CancelHotelBookingResponse>(
    `/hotel-bookings/${encodeURIComponent(bookingId)}/cancel`,
    { ...options, method: "POST" },
  );
}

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

export interface DeleteReviewResponse {
  deleted: true;
}

export function deleteReview(reviewId: string, options?: ApiFetchOptions) {
  return apiFetch<DeleteReviewResponse>(`/reviews/${encodeURIComponent(reviewId)}`, {
    ...options,
    method: "DELETE",
  });
}

export function getHotelCancellationQuote(bookingId: string, options?: ApiFetchOptions) {
  return apiFetch<{ amount: number; percent: number }>(
    `/hotel-bookings/${encodeURIComponent(bookingId)}/cancellation`,
    { cache: "no-store", ...options },
  );
}

export function retryHotelCancellationRefund(bookingId: string) {
  return apiFetch<CancelHotelBookingResponse["refund"]>(
    `/hotel-bookings/${encodeURIComponent(bookingId)}/refund/retry`,
    { method: "POST" },
  );
}
