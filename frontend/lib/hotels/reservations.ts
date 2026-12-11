import type { BadgeTone } from "@/components/ui";
import {
  normalizeHotelStatus,
  type BookingStatus,
  type HotelReservationGroupsResponse,
  type HotelReservationRoom,
  type HotelReservationSummary,
} from "@/lib/api";
import { DESIGN_TOKENS } from "@/lib/design-tokens";
import {
  bookingStatusTone,
  formatDateTime,
  holdSecondsLeft,
  plural,
} from "@/lib/format";
import { todayIsoUtc } from "./stay";

export { formatDateTime, holdSecondsLeft, plural };

export const RESERVATIONS_PAGE_SIZE = DESIGN_TOKENS.DEFAULT_PAGE_SIZE;

export type ReservationTab = "pendingPayment" | "upcoming" | "past" | "cancelled";

const RESERVATION_TAB_LABELS: Record<ReservationTab, string> = {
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

export interface StatusDisplay {
  label: string;
  tone: BadgeTone;
}

export function statusDisplay(status: string): StatusDisplay {
  const normalized: BookingStatus | null = normalizeHotelStatus(status);
  return {
    label: normalized ?? status,
    tone: bookingStatusTone(normalized),
  };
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

export function paymentStatusLabel(status: string): string {
  return PAYMENT_LABELS[status] ?? status;
}

export function canCancel(reservation: Pick<HotelReservationSummary, "status" | "checkIn">, today = todayIsoUtc()): boolean {
  return isStatus(reservation.status, "Confirmed") && reservation.checkIn.slice(0, 10) > today;
}

export function canReview(reservation: Pick<HotelReservationSummary, "status">): boolean {
  return isStatus(reservation.status, "Completed");
}

export function roomLabel(room: HotelReservationRoom, index: number): string {
  let name: string;
  if (room.number !== undefined && room.number !== null) {
    name = `Room ${room.number}`;
  } else {
    name = `Room ${index + 1}`;
  }
  if (room.type) {
    return `${name} · ${room.type}`;
  }
  return name;
}

export interface GuestCounts {
  adults: number;
  children: number;
}

export function guestsLabel(guests: GuestCounts): string {
  const adults = plural(guests.adults, "adult", "adults");
  if (guests.children > 0) {
    return `${adults}, ${plural(guests.children, "child", "children")}`;
  }
  return adults;
}

export function roomGuestsLabel(room: HotelReservationRoom): string {
  if (typeof room.adults === "number") {
    const children = room.childAges ?? [];
    const base = plural(room.adults, "adult", "adults");
    if (children.length === 0) {
      return base;
    }
    const ages = children
      .map((age) => {
        if (age === 0) {
          return "under 1";
        }
        return String(age);
      })
      .join(", ");
    return `${base}, ${plural(children.length, "child", "children")} (${ages})`;
  }
  return plural(room.guests, "guest", "guests");
}

const TIME = new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit" });

export function formatTime(iso: string | null | undefined): string {
  if (!iso) {
    return "—";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return TIME.format(date);
}
