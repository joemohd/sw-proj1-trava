/**
 * Pure helpers for the "My hotel reservations" pages (HTL-20, HTL-21, HTL-23).
 * Statuses arrive lowercase from the backend ("pending payment", …) and are
 * normalised for display (GEN-11). Fields added by backend PR #52 are optional
 * and every helper copes with them being absent.
 */
import type { BadgeTone } from "@/components/ui";
import {
  normalizeHotelStatus,
  type BookingStatus,
  type HotelReservationGroupsResponse,
  type HotelReservationRoom,
  type HotelReservationSummary,
} from "@/lib/api";
import { todayIsoUtc } from "./stay";

export const RESERVATIONS_PAGE_SIZE = 10;

export type ReservationTab = "pendingPayment" | "upcoming" | "past" | "cancelled";

export const RESERVATION_TAB_LABELS: Record<ReservationTab, string> = {
  pendingPayment: "Pending payment",
  upcoming: "Upcoming",
  past: "Past",
  cancelled: "Cancelled",
};

export interface ReservationGroup {
  key: ReservationTab;
  label: string;
  items: HotelReservationSummary[];
}

/**
 * Upcoming / Past / Cancelled always; "Pending payment" first, only when the
 * backend sends that group and it has items.
 */
export function reservationGroups(data: HotelReservationGroupsResponse): ReservationGroup[] {
  const groups: ReservationGroup[] = [];
  if (data.pendingPayment && data.pendingPayment.length > 0) {
    groups.push({ key: "pendingPayment", label: RESERVATION_TAB_LABELS.pendingPayment, items: data.pendingPayment });
  }
  for (const key of ["upcoming", "past", "cancelled"] as const) {
    groups.push({ key, label: RESERVATION_TAB_LABELS[key], items: data[key] ?? [] });
  }
  return groups;
}

/** Status text plus a tone; the text always carries the meaning (not colour alone). */
export function statusDisplay(status: string): { label: string; tone: BadgeTone } {
  const normalized: BookingStatus | null = normalizeHotelStatus(status);
  switch (normalized) {
    case "Pending Payment":
      return { label: normalized, tone: "warning" };
    case "Confirmed":
      return { label: normalized, tone: "success" };
    case "Completed":
      return { label: normalized, tone: "accent" };
    case "Cancelled":
    case "Expired":
      return { label: normalized, tone: "error" };
    default:
      return { label: status, tone: "accent" };
  }
}

export function isStatus(status: string, expected: BookingStatus): boolean {
  return normalizeHotelStatus(status) === expected;
}

const PAYMENT_LABELS: Record<string, string> = {
  succeeded: "Paid",
  processing: "Processing",
  requires_payment_method: "Awaiting payment",
  requires_confirmation: "Awaiting confirmation",
  requires_action: "Awaiting authentication",
  canceled: "Cancelled",
};

/** Plain wording for a Stripe PaymentIntent status. */
export function paymentStatusLabel(status: string): string {
  return PAYMENT_LABELS[status] ?? status;
}

/**
 * HTL-21: only a Confirmed reservation, and only before the check-in date
 * (backend: check-in at UTC midnight must be after today's UTC midnight).
 */
export function canCancel(reservation: Pick<HotelReservationSummary, "status" | "checkIn">, today = todayIsoUtc()): boolean {
  return isStatus(reservation.status, "Confirmed") && reservation.checkIn.slice(0, 10) > today;
}

/** HTL-23: reviews only for completed stays. */
export function canReview(reservation: Pick<HotelReservationSummary, "status">): boolean {
  return isStatus(reservation.status, "Completed");
}

export function roomLabel(room: HotelReservationRoom, index: number): string {
  const name = room.number !== undefined && room.number !== null ? `Room ${room.number}` : `Room ${index + 1}`;
  return room.type ? `${name} · ${room.type}` : name;
}

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function guestsLabel(guests: { adults: number; children: number }): string {
  const adults = plural(guests.adults, "adult", "adults");
  return guests.children > 0 ? `${adults}, ${plural(guests.children, "child", "children")}` : adults;
}

/** Per-room guests from the additive fields, or the plain guest count. */
export function roomGuestsLabel(room: HotelReservationRoom): string {
  if (typeof room.adults === "number") {
    const children = room.childAges ?? [];
    const base = plural(room.adults, "adult", "adults");
    if (children.length === 0) return base;
    const ages = children.map((age) => (age === 0 ? "under 1" : String(age))).join(", ");
    return `${base}, ${plural(children.length, "child", "children")} (${ages})`;
  }
  return plural(room.guests, "guest", "guests");
}

const DATE_TIME = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** A timestamp in the viewer's local time, e.g. "Dec 10, 2026, 02:46 PM". */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : DATE_TIME.format(date);
}

const TIME = new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit" });

/** Local time of day, e.g. "02:46 PM". */
export function formatTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : TIME.format(date);
}

/** Seconds left on a hold, never negative; null when there is no hold time. */
export function holdSecondsLeft(holdExpiresAt: string | null | undefined, now = Date.now()): number | null {
  if (!holdExpiresAt) return null;
  const expires = Date.parse(holdExpiresAt);
  return Number.isNaN(expires) ? null : Math.max(0, Math.round((expires - now) / 1000));
}
