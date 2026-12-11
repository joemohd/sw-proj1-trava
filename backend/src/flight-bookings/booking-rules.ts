import { randomInt } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { DateTime } from 'luxon';
import { BookingStatus, PassengerType } from '../database/schemas/expense.schema.js';
import { Seat, SeatAvailability } from '../database/schemas/flight.schema.js';
import {
  ADULT_MIN_AGE,
  CHILD_MIN_AGE,
  INFANT_FARE_PERCENT,
  REFERENCE_ALPHABET,
  REFERENCE_LENGTH,
} from './flight-bookings.constants.js';

export interface SeatCoordinate {
  row: number;
  column: string;
}

export interface BaggageLimits {
  maxExtraBagCount: number;
  maxBagWeight: number;
}

export interface BookingNameSegment {
  airlineCode: string;
  number: string;
  from: string;
  to: string;
}

export function ageOn(dateOfBirth: string, onDate: string): number {
  const [birthYear, birthMonthDay] = [Number(dateOfBirth.slice(0, 4)), dateOfBirth.slice(5)];
  const [year, monthDay] = [Number(onDate.slice(0, 4)), onDate.slice(5)];
  let age = year - birthYear;
  if (monthDay < birthMonthDay) {
    age -= 1;
  }
  return age;
}

export function passengerTypeOn(dateOfBirth: string, departureDate: string, label: string): PassengerType {
  const parsed = DateTime.fromISO(dateOfBirth, { zone: 'utc' });
  if (!parsed.isValid || parsed.toISODate() !== dateOfBirth) {
    throw new BadRequestException(`${label}: date of birth "${dateOfBirth}" is not a valid date.`);
  }
  if (dateOfBirth > departureDate) {
    throw new BadRequestException(`${label}: date of birth is after the outbound departure date.`);
  }
  const age = ageOn(dateOfBirth, departureDate);
  if (age >= ADULT_MIN_AGE) {
    return PassengerType.ADULT;
  }
  if (age >= CHILD_MIN_AGE) {
    return PassengerType.CHILD;
  }
  return PassengerType.INFANT;
}

export function assertPassengerMix(types: PassengerType[]): void {
  const adults = types.filter((type) => type === PassengerType.ADULT).length;
  const infants = types.filter((type) => type === PassengerType.INFANT).length;
  if (adults === 0) {
    throw new BadRequestException('A booking needs at least one adult (12 or older on the outbound departure date).');
  }
  if (infants > adults) {
    throw new BadRequestException(`Each infant needs an adult: ${infants} infant(s) but only ${adults} adult(s).`);
  }
}

export function normalizePassport(passportNumber: string): string {
  return passportNumber.replace(/\s+/g, '').toUpperCase();
}

export function assertUniquePassports(passportNumbers: string[]): void {
  const seen = new Set<string>();
  for (const passport of passportNumbers.map(normalizePassport)) {
    if (seen.has(passport)) {
      throw new BadRequestException(`Passport/ID number ${passport} is used for more than one passenger.`);
    }
    seen.add(passport);
  }
}

export function infantFare(seatPrice: number): number {
  return Math.round((seatPrice * INFANT_FARE_PERCENT) / 100);
}

export function segmentFare(seatPrice: number, seatedPassengers: number, infants: number): number {
  return seatPrice * seatedPassengers + infantFare(seatPrice) * infants;
}

export function assertBaggage(
  extraBagWeights: number[][],
  limits: BaggageLimits,
  flightLabel: string,
): void {
  extraBagWeights.forEach((weights, index) => {
    if (weights.length > limits.maxExtraBagCount) {
      throw new BadRequestException(
        `Passenger ${index + 1}: ${weights.length} extra bag(s), but ${flightLabel} allows at most ${limits.maxExtraBagCount} per passenger.`,
      );
    }
    const tooHeavy = weights.find((weight) => weight > limits.maxBagWeight);
    if (tooHeavy !== undefined) {
      throw new BadRequestException(
        `Passenger ${index + 1}: a ${tooHeavy} kg bag is over the ${limits.maxBagWeight} kg limit on ${flightLabel}.`,
      );
    }
  });
}

export function baggageFee(priceExtraBag: number, extraBags: number): number {
  return priceExtraBag * extraBags;
}

export function pickSeats(seats: Seat[], count: number, random?: (max: number) => number): SeatCoordinate[] | null {
  const available = seats
    .filter((seat) => seat.availability === SeatAvailability.AVAILABLE)
    .sort(bySeatOrder);
  if (available.length < count) {
    return null;
  }

  const byRow = new Map<number, Seat[]>();
  for (const seat of available) {
    byRow.set(seat.row, [...(byRow.get(seat.row) ?? []), seat]);
  }
  const rowsWithRoom = [...byRow.values()].filter((rowSeats) => rowSeats.length >= count);

  let picked: Seat[];
  if (!random) {
    picked = (rowsWithRoom[0] ?? available).slice(0, count);
  } else if (rowsWithRoom.length) {
    const rowSeats = rowsWithRoom[random(rowsWithRoom.length)];
    const start = random(rowSeats.length - count + 1);
    picked = rowSeats.slice(start, start + count);
  } else {
    const pool = [...available];
    for (let i = 0; i < count; i += 1) {
      const j = i + random(pool.length - i);
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    picked = pool.slice(0, count).sort(bySeatOrder);
  }
  return picked.map(({ row, column }) => ({ row, column }));
}

function bySeatOrder(a: Seat, b: Seat): number {
  return a.row - b.row || a.column.localeCompare(b.column);
}

export function generateReference(random: (max: number) => number = randomInt): string {
  return Array.from({ length: REFERENCE_LENGTH }, () => REFERENCE_ALPHABET[random(REFERENCE_ALPHABET.length)]).join('');
}

export function isReferenceVisible(status: BookingStatus): boolean {
  return [BookingStatus.CONFIRMED, BookingStatus.COMPLETED, BookingStatus.CANCELLED].includes(status);
}

export function bookingName(segments: BookingNameSegment[]): string {
  return segments.map((segment) => `${segment.airlineCode} ${segment.number} ${segment.from} -> ${segment.to}`).join(', ');
}
