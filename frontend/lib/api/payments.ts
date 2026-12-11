import { apiFetch, type ApiFetchOptions } from "./client";
import { BOOKING_STATUSES, type BookingStatus } from "./bookings";

export type PaymentBookingType = "flight" | "hotel";

const PAYMENT_BOOKING_TYPES: readonly PaymentBookingType[] = ["flight", "hotel"];

export const PLATFORM_CURRENCY = "usd";

export type PaymentIntentStatus =
  | "requires_payment_method"
  | "requires_confirmation"
  | "requires_action"
  | "processing"
  | "requires_capture"
  | "canceled"
  | "succeeded";

export const RETRYABLE_INTENT_STATUSES: readonly PaymentIntentStatus[] = [
  "requires_payment_method",
  "requires_confirmation",
  "requires_action",
];

export interface RefundTier {
  daysBefore: number;
  refundPercentage: number;
}

interface BaggagePolicy {
  priceExtraBag: number;
  maxExtraBagCount: number;
  maxBagWeightKg: number | null;
}

export interface ProviderPolicies {
  providerType: "airline" | "hotel";
  providerId: string;
  name: string;
  cancellationTiers: RefundTier[];
  baggage?: BaggagePolicy;
  checkInTime?: string | null;
  checkOutTime?: string | null;
}

export interface BookingPolicies {
  bookingType: PaymentBookingType;
  bookingId: string;
  accepted: boolean;
  acceptedAt: string | null;
  providers: ProviderPolicies[];
}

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
  id: string;
  amount: number;
  bookingStatus: BookingStatus | null;
}

export type RefundStatus = "Pending" | "Refunded" | "Failed";

export interface Refund {
  id: string;
  bookingType: PaymentBookingType;
  bookingId: string;
  amount: number;
  currency: string;
  status: RefundStatus;
  stripeStatus: string | null;
  failureReason: string | null;
  createdAt: string;
}

const PAYMENT_INTENT_ID = /^pi_[A-Za-z0-9]+$/;
const OBJECT_ID = /^[a-f0-9]{24}$/i;

export function isPaymentBookingType(value: unknown): value is PaymentBookingType {
  return value === "flight" || value === "hotel";
}

export function isPaymentIntentId(value: string): boolean {
  return PAYMENT_INTENT_ID.test(value);
}

export function isObjectId(value: string): boolean {
  return OBJECT_ID.test(value);
}

export function normalizeBookingStatus(raw: string | null | undefined): BookingStatus | null {
  if (!raw) {
    return null;
  }
  const key = raw.trim().toLowerCase();
  return BOOKING_STATUSES.find((status) => status.toLowerCase() === key) ?? null;
}

function toPayment(raw: PaymentResponseRaw): Payment {
  return { ...raw, bookingStatus: normalizeBookingStatus(raw.bookingStatus) };
}

const bookingPath = (type: PaymentBookingType, bookingId: string) =>
  `/bookings/${type}/${encodeURIComponent(bookingId)}`;

export function getBookingPolicies(
  type: PaymentBookingType,
  bookingId: string,
  options?: ApiFetchOptions,
) {
  return apiFetch<BookingPolicies>(`${bookingPath(type, bookingId)}/policies`, options);
}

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

export async function retryPayment(paymentId: string, options?: ApiFetchOptions): Promise<Payment> {
  const raw = await apiFetch<PaymentResponseRaw>(
    `/payments/${encodeURIComponent(paymentId)}/retry`,
    { ...options, method: "POST", body: {} },
  );
  return toPayment(raw);
}

export async function getPayment(paymentId: string, options?: ApiFetchOptions): Promise<Payment> {
  const raw = await apiFetch<PaymentResponseRaw>(
    `/payments/${encodeURIComponent(paymentId)}`,
    { cache: "no-store", ...options },
  );
  return toPayment(raw);
}

export function getRefund(refundId: string, options?: ApiFetchOptions) {
  return apiFetch<Refund>(`/refunds/${encodeURIComponent(refundId)}`, {
    cache: "no-store",
    ...options,
  });
}
