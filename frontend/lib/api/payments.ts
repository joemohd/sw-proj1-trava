import { apiFetch, type ApiFetchOptions } from "./client";
import { BOOKING_STATUSES, type BookingStatus } from "./bookings";

/**
 * Payments & refunds API client (PAY-01, PAY-02, PAY-03, PAY-04).
 *
 * Card details never pass through here: the browser confirms the PaymentIntent
 * with Stripe Elements, and the backend verifies the result with Stripe before
 * a booking becomes Confirmed (PAY-01, GEN-13).
 */

export type PaymentBookingType = "flight" | "hotel";

export const PAYMENT_BOOKING_TYPES: readonly PaymentBookingType[] = ["flight", "hotel"];

/** PAY-04: single platform currency for every booking, payment and refund amount. */
export const PLATFORM_CURRENCY = "usd";

/** Stripe PaymentIntent statuses (https://docs.stripe.com/payments/paymentintents/lifecycle). */
export type PaymentIntentStatus =
  | "requires_payment_method"
  | "requires_confirmation"
  | "requires_action"
  | "processing"
  | "requires_capture"
  | "canceled"
  | "succeeded";

/** Intent states the user can still pay from while the hold lasts (PAY-01). */
export const RETRYABLE_INTENT_STATUSES: readonly PaymentIntentStatus[] = [
  "requires_payment_method",
  "requires_confirmation",
  "requires_action",
];

export interface RefundTier {
  /** Applies when at least this many days are left before departure / check-in. */
  daysBefore: number;
  refundPercentage: number;
}

export interface BaggagePolicy {
  /** Price per extra bag in integer cents (PAY-04). */
  priceExtraBag: number;
  maxExtraBagCount: number;
  maxBagWeightKg: number | null;
}

/** PAY-02: one provider's policies (airline: cancellation + baggage; hotel: cancellation + check-in/out). */
export interface ProviderPolicies {
  providerType: "airline" | "hotel";
  providerId: string;
  name: string;
  cancellationTiers: RefundTier[];
  baggage?: BaggagePolicy;
  /** "HH:mm" (hotel only) */
  checkInTime?: string | null;
  /** "HH:mm" (hotel only) */
  checkOutTime?: string | null;
}

export interface BookingPolicies {
  bookingType: PaymentBookingType;
  bookingId: string;
  accepted: boolean;
  /** UTC ISO timestamp of acceptance */
  acceptedAt: string | null;
  providers: ProviderPolicies[];
}

/** Raw PaymentResponseDto from the backend. */
interface PaymentResponseRaw {
  id: string;
  bookingType: PaymentBookingType;
  bookingId: string;
  amount: number;
  currency: string;
  status: PaymentIntentStatus;
  bookingStatus: string;
  clientSecret: string | null;
  lastError: string | null;
  holdExpiresAt: string | null;
}

export interface Payment extends Omit<PaymentResponseRaw, "bookingStatus"> {
  /** Stripe PaymentIntent id (`pi_...`) */
  id: string;
  /** Integer cents (PAY-04) */
  amount: number;
  /** Normalized booking lifecycle status (GEN-11); null if the backend sent an unknown value. */
  bookingStatus: BookingStatus | null;
}

export type RefundStatus = "Pending" | "Refunded" | "Failed";

export interface Refund {
  id: string;
  bookingType: PaymentBookingType;
  bookingId: string;
  /** Integer cents (PAY-04) */
  amount: number;
  currency: string;
  status: RefundStatus;
  /** Stripe's own refund status */
  stripeStatus: string | null;
  failureReason: string | null;
  createdAt: string;
}

const PAYMENT_INTENT_ID = /^pi_[A-Za-z0-9]+$/;
const OBJECT_ID = /^[a-f0-9]{24}$/i;

export function isPaymentBookingType(value: unknown): value is PaymentBookingType {
  return value === "flight" || value === "hotel";
}

/** Mirrors the backend's `pi_...` param validation so bad links render not-found without a request. */
export function isPaymentIntentId(value: string): boolean {
  return PAYMENT_INTENT_ID.test(value);
}

/** Booking and refund ids are MongoDB ObjectIds. */
export function isObjectId(value: string): boolean {
  return OBJECT_ID.test(value);
}

/**
 * The backend stores lifecycle statuses in lower case ("pending payment");
 * map them onto the canonical Title Case values (GEN-11).
 */
export function normalizeBookingStatus(raw: string | null | undefined): BookingStatus | null {
  if (!raw) return null;
  const key = raw.trim().toLowerCase();
  return BOOKING_STATUSES.find((status) => status.toLowerCase() === key) ?? null;
}

function toPayment(raw: PaymentResponseRaw): Payment {
  return { ...raw, bookingStatus: normalizeBookingStatus(raw.bookingStatus) };
}

const bookingPath = (type: PaymentBookingType, bookingId: string) =>
  `/bookings/${type}/${encodeURIComponent(bookingId)}`;

/** GET /api/bookings/:type/:id/policies (PAY-02) */
export function getBookingPolicies(
  type: PaymentBookingType,
  bookingId: string,
  options?: ApiFetchOptions,
) {
  return apiFetch<BookingPolicies>(`${bookingPath(type, bookingId)}/policies`, options);
}

/** POST /api/bookings/:type/:id/accept-policies (PAY-02) — acceptance is stored with a timestamp. */
export function acceptBookingPolicies(
  type: PaymentBookingType,
  bookingId: string,
  options?: ApiFetchOptions,
) {
  return apiFetch<BookingPolicies>(`${bookingPath(type, bookingId)}/accept-policies`, {
    ...options,
    method: "POST",
    body: { accepted: true },
  });
}

/** POST /api/payments (PAY-01) — creates or reuses the booking's PaymentIntent. */
export async function createPayment(
  bookingType: PaymentBookingType,
  bookingId: string,
  options?: ApiFetchOptions,
): Promise<Payment> {
  const raw = await apiFetch<PaymentResponseRaw>("/payments", {
    ...options,
    method: "POST",
    body: { bookingType, bookingId },
  });
  return toPayment(raw);
}

/** POST /api/payments/:id/retry (PAY-01) — refreshes a failed intent while the hold lasts. */
export async function retryPayment(paymentId: string, options?: ApiFetchOptions): Promise<Payment> {
  const raw = await apiFetch<PaymentResponseRaw>(
    `/payments/${encodeURIComponent(paymentId)}/retry`,
    { ...options, method: "POST", body: {} },
  );
  return toPayment(raw);
}

/** GET /api/payments/:id (PAY-01) — read back from Stripe; Confirmed only once the backend verified it. */
export async function getPayment(paymentId: string, options?: ApiFetchOptions): Promise<Payment> {
  const raw = await apiFetch<PaymentResponseRaw>(
    `/payments/${encodeURIComponent(paymentId)}`,
    { cache: "no-store", ...options },
  );
  return toPayment(raw);
}

/** GET /api/refunds/:id (PAY-03) */
export function getRefund(refundId: string, options?: ApiFetchOptions) {
  return apiFetch<Refund>(`/refunds/${encodeURIComponent(refundId)}`, {
    cache: "no-store",
    ...options,
  });
}
