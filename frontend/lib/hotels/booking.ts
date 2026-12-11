/**
 * Pure helpers for hotel room selection, validation, cancellation-tier wording
 * and reviewer names (HTL-10, HTL-15, HTL-16, HTL-24). Validation mirrors
 * backend/src/hotel-bookings/dto/create-hotel-booking.dto.ts and the service
 * checks so the user sees problems inline (GEN-02); the backend stays
 * authoritative.
 */
import type {
  AvailableHotelRoomWithTotal,
  CreateHotelBookingPayload,
  HotelDetailsCancellationTier,
  HotelReservationSummary,
} from "@/lib/api";
import { formatPersonName } from "@/lib/format";
import { ROUTES } from "@/lib/routes";

/** HTL-18: re-check the same stay without assuming its previous rooms are still free. */
export function hotelBookingRecheckHref(booking: HotelReservationSummary | null): string {
  if (!booking?.hotel) return ROUTES.hotels;

  return ROUTES.hotel(booking.hotel.id, {
    checkIn: booking.checkIn.slice(0, 10),
    checkOut: booking.checkOut.slice(0, 10),
    guests: booking.guests.total,
    rooms: booking.rooms.length,
  });
}

const MAX_ROOMS_PER_BOOKING = 10;
export const MAX_ADULTS_PER_ROOM = 20;
export const MAX_CHILD_AGE = 17;

export interface RoomGuests {
  adults: number;
  childAges: number[];
}

/** Selected rooms keyed by room id, in selection order. */
export type RoomSelection = Record<string, RoomGuests>;

export interface SelectionErrors {
  /** Problems with the reservation as a whole. */
  form?: string;
  /** Per-room problems keyed by room id. */
  rooms: Record<string, string>;
}

export function guestsInRoom(guests: RoomGuests): number {
  return guests.adults + guests.childAges.length;
}

/**
 * HTL-15 / HTL-16 rules: 1–10 rooms, at least one adult across the
 * reservation, at least one guest per room, adults 0–20, child ages 0–17,
 * and adults + children ≤ the room's maximum occupancy.
 */
export function validateSelection(
  selection: RoomSelection,
  rooms: AvailableHotelRoomWithTotal[],
): SelectionErrors {
  const errors: SelectionErrors = { rooms: {} };
  const ids = Object.keys(selection);

  if (ids.length === 0) {
    errors.form = "Select at least one room.";
    return errors;
  }
  if (ids.length > MAX_ROOMS_PER_BOOKING) {
    errors.form = `You can reserve up to ${MAX_ROOMS_PER_BOOKING} rooms at once.`;
  }

  let adults = 0;
  for (const id of ids) {
    const guests = selection[id];
    const room = rooms.find((item) => item.id === id);
    adults += guests.adults;
    if (!Number.isInteger(guests.adults) || guests.adults < 0 || guests.adults > MAX_ADULTS_PER_ROOM) {
      errors.rooms[id] = `Adults must be a whole number from 0 to ${MAX_ADULTS_PER_ROOM}.`;
    } else if (guests.childAges.some((age) => !Number.isInteger(age) || age < 0 || age > MAX_CHILD_AGE)) {
      errors.rooms[id] = `Choose an age from 0 to ${MAX_CHILD_AGE} for each child.`;
    } else if (guestsInRoom(guests) < 1) {
      errors.rooms[id] = "Each room needs at least one guest.";
    } else if (room && guestsInRoom(guests) > room.maxOccupancy) {
      errors.rooms[id] = `This room sleeps up to ${room.maxOccupancy}.`;
    }
  }

  if (!errors.form && adults < 1) {
    errors.form = "At least one adult must stay in the reservation.";
  }
  return errors;
}

export function hasSelectionErrors(errors: SelectionErrors): boolean {
  return Boolean(errors.form) || Object.keys(errors.rooms).length > 0;
}

export function toBookingPayload(
  hotelId: string,
  checkIn: string,
  checkOut: string,
  selection: RoomSelection,
): CreateHotelBookingPayload {
  return {
    hotelId,
    checkIn,
    checkOut,
    rooms: Object.entries(selection).map(([roomId, guests]) => ({
      roomId,
      adults: guests.adults,
      childAges: guests.childAges,
    })),
  };
}

export interface TierLine {
  label: string;
  percent: number;
  /** The tier's start day; null for the implicit 0% "no tier applies" line. */
  startDay: number | null;
}

/**
 * Human wording for cancellation tiers (HTL-10). Each tier applies from its
 * start day until the next tier starts; with no tier the refund is 0%.
 */
export function describeCancellationTiers(tiers: HotelDetailsCancellationTier[]): TierLine[] {
  const sorted = [...tiers].sort((a, b) => b.daysBeforeCheckIn - a.daysBeforeCheckIn);
  const lines: TierLine[] = sorted.map((tier, index) => {
    const start = tier.daysBeforeCheckIn;
    const upper = index === 0 ? null : sorted[index - 1].daysBeforeCheckIn - 1;
    let label: string;
    if (upper === null) {
      label = start === 0 ? "Any time before check-in" : `${start}+ days before check-in`;
    } else if (start === upper) {
      label = `${start} ${start === 1 ? "day" : "days"} before check-in`;
    } else if (start === 0) {
      label = `Less than ${upper + 1} days before check-in`;
    } else {
      label = `${start}–${upper} days before check-in`;
    }
    return { label, percent: tier.refundPercentage, startDay: start };
  });
  const lowest = sorted[sorted.length - 1]?.daysBeforeCheckIn;
  if (lowest === undefined) {
    return [{ label: "Any time before check-in", percent: 0, startDay: null }];
  }
  if (lowest > 0) {
    lines.push({ label: `Less than ${lowest} ${lowest === 1 ? "day" : "days"} before check-in`, percent: 0, startDay: null });
  }
  return lines;
}

/** The reviewer's user id from the reviews endpoint's `user` field, if present. */
export function reviewerId(user: unknown): string | null {
  if (!user || typeof user !== "object") return null;
  const record = user as Record<string, unknown>;
  const id = record.id ?? record._id;
  return typeof id === "string" ? id : null;
}

/**
 * Reviewer display name (ACC-12). The reviews endpoint currently returns only
 * `{ _id }` for the user (backend gap), so fall back to "Guest"; anonymised
 * accounts that do carry name fields still read "Deleted user".
 */
export function reviewerName(user: unknown): string {
  if (user && typeof user === "object" && ("fullName" in user || "username" in user)) {
    return formatPersonName(user);
  }
  return "Guest";
}
