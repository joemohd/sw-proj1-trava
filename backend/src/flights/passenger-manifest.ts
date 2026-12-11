import { Types } from 'mongoose';
import { BookingStatus, FlightPassenger, FlightSegment, PassengerType } from '../database/schemas/expense.schema.js';
import { CabinType } from '../database/schemas/flight.schema.js';

export const MANIFEST_STATUSES = [BookingStatus.CONFIRMED, BookingStatus.CANCELLED];

export interface ManifestBooking {
  _id: Types.ObjectId;
  reference: string;
  status: BookingStatus;
  segments: Pick<FlightSegment, 'flightId' | 'cabinName' | 'seats'>[];
  passengers: Pick<FlightPassenger, 'fullName' | 'type' | 'extraBagWeights'>[];
}

interface ManifestPassenger {
  fullName: string;
  type: PassengerType;
  seat: string | null;
  extraBagWeights: number[];
}

export interface ManifestEntry {
  id: string;
  reference: string;
  status: BookingStatus;
  cabinName: CabinType;
  passengers: ManifestPassenger[];
}

export function manifestEntry(booking: ManifestBooking, flightId: Types.ObjectId): ManifestEntry {
  const segment = booking.segments.find((candidate) => candidate.flightId.equals(flightId));
  const seatOf = (index: number) => {
    const seat = segment?.seats.find((candidate) => candidate.passengerIndex === index);
    if (seat) {
      return `${seat.row}${seat.column}`;
    }
    return null;
  };
  return {
    id: booking._id.toString(),
    reference: booking.reference,
    status: booking.status,
    cabinName: segment?.cabinName ?? CabinType.ECONOMY,
    passengers: booking.passengers.map((passenger, index) => ({
      fullName: passenger.fullName,
      type: passenger.type,
      seat: seatOf(index),
      extraBagWeights: passenger.extraBagWeights ?? [],
    })),
  };
}

export const MANIFEST_CSV_HEADER = ['Reference', 'Passenger name', 'Type', 'Cabin', 'Seat', 'Extra bags', 'Status'];

export function manifestRows(entries: ManifestEntry[]): string[][] {
  return entries.flatMap((entry) =>
    entry.passengers.map((passenger) => [
      entry.reference,
      passenger.fullName,
      passenger.type,
      entry.cabinName,
      passenger.seat ?? '',
      String(passenger.extraBagWeights.length),
      entry.status,
    ]),
  );
}

export function neutraliseCell(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

export function csvCell(value: string): string {
  const safe = neutraliseCell(value);
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function toCsv(header: string[], rows: string[][]): string {
  return '﻿' + [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function manifestFilename(airlineCode: string, flightNumber: string, localDepartureDate: string): string {
  return `${airlineCode}${flightNumber}-${localDepartureDate}-passengers.csv`.replace(/[^A-Za-z0-9.-]/g, '');
}
