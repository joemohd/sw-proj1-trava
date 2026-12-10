import type { BadgeTone } from "@/components/ui";
import { ApiError, type BookingStatus } from "@/lib/api";
import type {
  BookingPassenger,
  BookingSegment,
  FlightBookingItem,
} from "@/lib/api/bookings";
import { normalizeBookingStatus } from "@/lib/api/payments";
import { formatShortDateUtc, parseLocalTime } from "@/lib/format";

/** GEN-11: Title Case status (the backend sends lower case). */
export function bookingStatus(booking: Pick<FlightBookingItem, "status">): BookingStatus {
  return normalizeBookingStatus(booking.status) ?? "Confirmed";
}

export function statusTone(status: BookingStatus): BadgeTone {
  switch (status) {
    case "Confirmed":
      return "success";
    case "Pending Payment":
      return "warning";
    case "Cancelled":
    case "Expired":
      return "error";
    default:
      return "accent";
  }
}

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function isInfant(passenger: Pick<BookingPassenger, "type">): boolean {
  return passenger.type.toLowerCase() === "infant";
}

export function passengerTypeLabel(raw: string): string {
  if (!raw) return "Passenger";
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

/** Party mix for searches (FLT-12): types come from the booking, not recomputed. */
export function passengerMix(passengers: BookingPassenger[]) {
  let adults = 0;
  let children = 0;
  let infants = 0;
  for (const passenger of passengers) {
    const type = passenger.type.toLowerCase();
    if (type === "infant") infants += 1;
    else if (type === "child") children += 1;
    else adults += 1;
  }
  return { adults, children, infants };
}

export function hasDeparted(segment: BookingSegment | undefined, now = Date.now()): boolean {
  if (!segment) return true;
  const ms = Date.parse(segment.departure.timestamp);
  return Number.isNaN(ms) || ms <= now;
}

/** FLT-26/27/28 are only offered before the outbound flight leaves. */
export function isBeforeDeparture(booking: FlightBookingItem, now = Date.now()): boolean {
  return !hasDeparted(booking.segments[0], now);
}

export function holdSecondsLeft(iso: string | null | undefined, now = Date.now()): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.floor((ms - now) / 1000));
}

export function segmentLabel(index: number): string {
  return index === 0 ? "Outbound" : "Return";
}

export function routeTitle(booking: FlightBookingItem): string {
  const outbound = booking.segments[0];
  if (!outbound) return "Flight booking";
  const arrow = booking.segments.length > 1 ? "↔" : "→";
  return `${outbound.departure.iataCode} ${arrow} ${outbound.arrival.iataCode}`;
}

/** The reference is issued on payment; unpaid bookings say why they have none. */
export function referenceLabel(booking: FlightBookingItem): string {
  if (booking.reference) return `Ref. ${booking.reference}`;
  return bookingStatus(booking) === "Pending Payment" ? "Pending payment hold" : "No reference (never paid)";
}

/**
 * Airport-local strip values for FlightRoute (GEN-06): the times come straight
 * from `localTime`, labelled with the airport's IANA zone.
 */
export function segmentEndpoints(segment: BookingSegment) {
  const dep = parseLocalTime(segment.departure.localTime);
  const arr = parseLocalTime(segment.arrival.localTime);
  const dayDiff = dayDifference(dep.date, arr.date);
  return {
    dep,
    arr,
    departure: {
      time: dep.time,
      label: `${segment.departure.iataCode} · ${segment.departure.timeZone}`,
    },
    arrival: {
      time: arr.time,
      label: `${segment.arrival.iataCode} · ${segment.arrival.timeZone}`,
      dayOffset: dayDiff > 0 ? `+${dayDiff}` : undefined,
    },
    dateLabel: formatShortDateUtc(dep.date || segment.departure.timestamp),
  };
}

function dayDifference(fromDate: string, toDate: string): number {
  const from = Date.parse(`${fromDate}T00:00:00Z`);
  const to = Date.parse(`${toDate}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.round((to - from) / 86_400_000);
}

export function seatFor(passenger: BookingPassenger, segmentIndex: number): string | null {
  return passenger.seats.find((s) => s.segment === segmentIndex)?.seat ?? null;
}

/** Plain-language error copy; 5xx and network failures stay generic. */
export function errorCopy(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.status < 500) {
    return error.messages.join(" ") || fallback;
  }
  return fallback;
}

export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 400);
}

/** Today's date (YYYY-MM-DD) in UTC, used as the earliest selectable date. */
export function todayIso(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

const DATE_ONLY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** A calendar date (YYYY-MM-DD) such as a date of birth, never shifted by time zone. */
export function formatDateOnly(value: string): string {
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return value;
  return DATE_ONLY.format(new Date(Date.UTC(y, m - 1, d)));
}
