import type { BadgeTone } from "@/components/ui";
import { ApiError, type BookingStatus } from "@/lib/api";
import type {
  BookingPassenger,
  BookingSegment,
  FlightBookingItem,
} from "@/lib/api/bookings";
import { normalizeBookingStatus } from "@/lib/api/payments";
import {
  bookingStatusTone,
  formatShortDateUtc,
  formatShortDateWithYearUtc,
  holdSecondsLeft,
  parseLocalTime,
  plural,
} from "@/lib/format";

export { holdSecondsLeft, plural };

export function bookingStatus(booking: Pick<FlightBookingItem, "status">): BookingStatus {
  return normalizeBookingStatus(booking.status) ?? "Confirmed";
}

export function statusTone(status: BookingStatus): BadgeTone {
  return bookingStatusTone(status);
}

export function isInfant(passenger: Pick<BookingPassenger, "type">): boolean {
  return passenger.type.toLowerCase() === "infant";
}

export function passengerTypeLabel(raw: string): string {
  if (!raw) {
    return "Passenger";
  }
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

export function passengerMix(passengers: BookingPassenger[]) {
  let adults = 0;
  let children = 0;
  let infants = 0;
  for (const passenger of passengers) {
    const type = passenger.type.toLowerCase();
    if (type === "infant") {
      infants += 1;
    }
    else if (type === "child") {
      children += 1;
    }
    else {
      adults += 1;
    }
  }
  return { adults, children, infants };
}

export function hasDeparted(segment: BookingSegment | undefined, now = Date.now()): boolean {
  if (!segment) {
    return true;
  }
  const ms = Date.parse(segment.departure.timestamp);
  return Number.isNaN(ms) || ms <= now;
}

export function isBeforeDeparture(booking: FlightBookingItem, now = Date.now()): boolean {
  return !hasDeparted(booking.segments[0], now);
}

export function segmentLabel(index: number): string {
  if (index === 0) {
    return "Outbound";
  }
  return "Return";
}

export function routeTitle(booking: FlightBookingItem): string {
  const outbound = booking.segments[0];
  if (!outbound) {
    return "Flight booking";
  }
  let arrow = "→";
  if (booking.segments.length > 1) {
    arrow = "↔";
  }
  return `${outbound.departure.iataCode} ${arrow} ${outbound.arrival.iataCode}`;
}

export function referenceLabel(booking: FlightBookingItem): string {
  if (booking.reference) {
    return `Ref. ${booking.reference}`;
  }
  if (bookingStatus(booking) === "Pending Payment") {
    return "Pending payment hold";
  }
  return "No reference (never paid)";
}

export function segmentEndpoints(segment: BookingSegment) {
  const dep = parseLocalTime(segment.departure.localTime);
  const arr = parseLocalTime(segment.arrival.localTime);
  const dayDiff = dayDifference(dep.date, arr.date);
  let dayOffset: string | undefined;
  if (dayDiff > 0) {
    dayOffset = `+${dayDiff}`;
  }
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
      dayOffset,
    },
    dateLabel: formatShortDateUtc(dep.date || segment.departure.timestamp),
  };
}

function dayDifference(fromDate: string, toDate: string): number {
  const from = Date.parse(`${fromDate}T00:00:00Z`);
  const to = Date.parse(`${toDate}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) {
    return 0;
  }
  return Math.round((to - from) / 86_400_000);
}

export function seatFor(passenger: BookingPassenger, segmentIndex: number): string | null {
  return passenger.seats.find((s) => s.segment === segmentIndex)?.seat ?? null;
}

export function errorCopy(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.status < 500) {
    return error.messages.join(" ") || fallback;
  }
  return fallback;
}

export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 400);
}

export function todayIso(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function formatDateOnly(value: string): string {
  return formatShortDateWithYearUtc(value);
}
