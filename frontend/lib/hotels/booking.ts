import type {
  AvailableHotelRoomWithTotal,
  CreateHotelBookingPayload,
  HotelDetailsCancellationTier,
  HotelReservationSummary,
} from "@/lib/api";
import { formatPersonName } from "@/lib/format";
import { ROUTES } from "@/lib/routes";

export function hotelBookingRecheckHref(booking: HotelReservationSummary | null): string {
  if (!booking?.hotel) {
    return ROUTES.hotels;
  }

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

export type RoomSelection = Record<string, RoomGuests>;

export interface SelectionErrors {
  form?: string;
  rooms: Record<string, string>;
}

export function guestsInRoom(guests: RoomGuests): number {
  return guests.adults + guests.childAges.length;
}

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
  startDay: number | null;
}

export function describeCancellationTiers(tiers: HotelDetailsCancellationTier[]): TierLine[] {
  const sorted = [...tiers].sort((a, b) => b.daysBeforeCheckIn - a.daysBeforeCheckIn);
  const lines: TierLine[] = sorted.map((tier, index) => {
    const start = tier.daysBeforeCheckIn;
    let upper: number | null;
    if (index === 0) {
      upper = null;
    } else {
      upper = sorted[index - 1].daysBeforeCheckIn - 1;
    }
    let label: string;
    if (upper === null) {
      if (start === 0) {
        label = "Any time before check-in";
      } else {
        label = `${start}+ days before check-in`;
      }
    } else if (start === upper) {
      let dayUnit = "days";
      if (start === 1) {
        dayUnit = "day";
      }
      label = `${start} ${dayUnit} before check-in`;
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
    let dayUnit = "days";
    if (lowest === 1) {
      dayUnit = "day";
    }
    lines.push({ label: `Less than ${lowest} ${dayUnit} before check-in`, percent: 0, startDay: null });
  }
  return lines;
}

export function reviewerId(user: unknown): string | null {
  if (!user || typeof user !== "object") {
    return null;
  }
  const record = user as Record<string, unknown>;
  const id = record.id ?? record._id;
  if (typeof id === "string") {
    return id;
  }
  return null;
}

export function reviewerName(user: unknown): string {
  if (user && typeof user === "object" && ("fullName" in user || "username" in user)) {
    return formatPersonName(user);
  }
  return "Guest";
}
