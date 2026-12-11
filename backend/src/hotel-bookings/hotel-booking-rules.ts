import { BadRequestException } from '@nestjs/common';
import { DateTime } from 'luxon';
import { ADULT_AGE, MAX_NIGHTS } from './hotel-booking.constants.js';

export interface Stay {
  startDate: Date;
  endDate: Date;
  nights: number;
}
export interface RoomGuests {
  roomId: string;
  adults: number;
  childAges?: number[];
}
export interface DateRange {
  startDate: Date;
  endDate: Date;
}
export interface RoomOccupancyLimit {
  number: number;
  maxOccupancy: number;
}
export interface BookingStayWindow {
  startDate: Date;
  nightsCount: number;
}

function parseDateOnly(value: string, field: string): Date {
  const parsed = DateTime.fromISO(value, { zone: 'utc' });
  if (!parsed.isValid || parsed.toISODate() !== value) {
    throw new BadRequestException(`${field} "${value}" is not a valid date.`);
  }
  return parsed.toJSDate();
}

export function parseStay(checkIn: string, checkOut: string, today: string): Stay {
  const startDate = parseDateOnly(checkIn, 'checkIn');
  const endDate = parseDateOnly(checkOut, 'checkOut');
  if (endDate <= startDate) {
    throw new BadRequestException('checkOut must be after checkIn.');
  }
  if (checkIn < today) {
    throw new BadRequestException(`checkIn can't be in the past (today at the hotel is ${today}).`);
  }
  const nights = Math.round((endDate.getTime() - startDate.getTime()) / 86_400_000);
  if (nights > MAX_NIGHTS) {
    throw new BadRequestException(`A stay can be at most ${MAX_NIGHTS} nights.`);
  }
  return { startDate, endDate, nights };
}

export function assertGuests(rooms: RoomGuests[]): void {
  const seen = new Set<string>();
  rooms.forEach((room, index) => {
    if (seen.has(room.roomId)) {
      throw new BadRequestException(`Room ${room.roomId} is selected more than once.`);
    }
    seen.add(room.roomId);
    if (room.adults + (room.childAges?.length ?? 0) === 0) {
      throw new BadRequestException(`Room ${index + 1} has no guests.`);
    }
  });
  if (rooms.every((room) => room.adults === 0)) {
    throw new BadRequestException('A booking needs at least one adult.');
  }
}

export function assertOccupancy(guests: RoomGuests, room: RoomOccupancyLimit): void {
  const count = guests.adults + (guests.childAges?.length ?? 0);
  if (count > room.maxOccupancy) {
    throw new BadRequestException(`Room ${room.number} sleeps at most ${room.maxOccupancy}, but ${count} guests were assigned to it.`);
  }
}

export function guestAges(guests: RoomGuests): number[] {
  return [...Array.from({ length: guests.adults }, () => ADULT_AGE), ...(guests.childAges ?? [])];
}

export function stayTotal(pricesPerNight: number[], nights: number): number {
  return pricesPerNight.reduce((sum, price) => sum + price * nights, 0);
}

export function bookingRange(booking: BookingStayWindow): DateRange {
  const startDate = new Date(booking.startDate);
  startDate.setUTCHours(0, 0, 0, 0);
  const endDate = new Date(startDate);
  endDate.setUTCDate(endDate.getUTCDate() + booking.nightsCount);
  return { startDate, endDate };
}

export function rangesOverlap(a: DateRange, b: DateRange): boolean {
  return a.startDate < b.endDate && a.endDate > b.startDate;
}
