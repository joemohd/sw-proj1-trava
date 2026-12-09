/**
 * Pure helpers for hotel stays: date-only validation, nights, price inputs,
 * destination parsing and the cancellation-refund preview.
 * Dates are `YYYY-MM-DD` strings handled in UTC so they never shift across
 * time zones. The backend re-validates everything; these only mirror its rules
 * for inline feedback (GEN-02).
 */
import type { HotelCity } from "@/lib/api";

const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Today's date (UTC) as YYYY-MM-DD, matching the backend's todayUtcMidnight(). */
export function todayIsoUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** True for a real calendar date in YYYY-MM-DD form. */
export function isIsoDate(value: string | null | undefined): value is string {
  if (!value || !ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** UTC midnight timestamp for a YYYY-MM-DD string or an ISO datetime. */
function utcMidnight(value: string): number {
  return Date.parse(`${value.slice(0, 10)}T00:00:00Z`);
}

/** Whole nights between check-in and check-out (accepts dates or ISO datetimes). */
export function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.max(0, Math.round((utcMidnight(checkOut) - utcMidnight(checkIn)) / DAY_MS));
}

/** Whole days from `today` until `date` (negative once it has passed). */
export function daysUntil(date: string, today: string = todayIsoUtc()): number {
  return Math.floor((utcMidnight(date) - utcMidnight(today)) / DAY_MS);
}

export interface StayErrors {
  checkIn?: string;
  checkOut?: string;
}

/** HTL-11 / HTL-15: check-in not in the past, check-out strictly after check-in. */
export function validateStayDates(
  checkIn: string,
  checkOut: string,
  today: string = todayIsoUtc(),
): StayErrors {
  const errors: StayErrors = {};
  if (!isIsoDate(checkIn)) {
    errors.checkIn = "Choose a check-in date.";
  } else if (checkIn < today) {
    errors.checkIn = "Check-in can't be in the past.";
  }
  if (!isIsoDate(checkOut)) {
    errors.checkOut = "Choose a check-out date.";
  } else if (isIsoDate(checkIn) && checkOut <= checkIn) {
    errors.checkOut = "Check-out must be after check-in.";
  }
  return errors;
}

/**
 * Parses a dollar amount typed by the user into integer cents (PAY-04).
 * Returns undefined for blank input and null for invalid input.
 */
export function dollarsToCents(input: string): number | null | undefined {
  const trimmed = input.trim();
  if (trimmed === "") return undefined;
  if (!/^\d+(\.\d{0,2})?$/.test(trimmed)) return null;
  return Math.round(Number(trimmed) * 100);
}

/** Integer cents back to a plain dollar string for form inputs ("" when unset). */
export function centsToDollarsInput(cents: number | undefined): string {
  if (cents === undefined || !Number.isFinite(cents)) return "";
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

/**
 * Maps a free-text destination (e.g. `?q=` from CustomerSearchDesk) to the
 * search API's `city` or `country` filter, which match exact names (HTL-11).
 * Tries the whole text, then the part before a comma ("Cairo, Egypt").
 */
export function resolveDestination(
  query: string | null | undefined,
  cities: HotelCity[],
): { city?: string; country?: string } {
  const text = query?.trim();
  if (!text) return {};
  const candidates = [text, text.split(",")[0].trim()].filter(Boolean);
  for (const candidate of candidates) {
    const lower = candidate.toLowerCase();
    const city = cities.find((item) => item.name.toLowerCase() === lower);
    if (city) return { city: city.name };
    const country = cities.find((item) => item.countryName.toLowerCase() === lower);
    if (country) return { country: country.countryName };
  }
  return { city: candidates[candidates.length - 1] };
}

/** A cancellation tier in either backend shape (hotel details vs booking policies). */
export interface RefundTierLike {
  daysBefore?: number;
  daysBeforeCheckIn?: number;
  refundPercentage: number;
}

export interface RefundPreview {
  /** Whole days between today (UTC) and check-in. */
  daysBefore: number;
  /** The matching tier's lower bound, or null when no tier applies (0%). */
  tierStartDay: number | null;
  percent: number;
  /** Integer cents. */
  amount: number;
}

/**
 * HTL-10 / HTL-21 / PAY-03 preview: the tier with the largest start day that is
 * ≤ days before check-in, mirroring refundPercentFor() in
 * backend/src/hotel-bookings/hotel-bookings.service.ts. The API returns only
 * each tier's start day, so this assumes tiers run until the next one starts;
 * the backend's computed refund remains authoritative.
 */
export function previewRefund(
  tiers: RefundTierLike[],
  checkIn: string,
  totalCents: number,
  today: string = todayIsoUtc(),
): RefundPreview {
  const daysBefore = daysUntil(checkIn, today);
  const match = tiers
    .map((tier) => ({
      startDay: tier.daysBefore ?? tier.daysBeforeCheckIn ?? 0,
      percent: tier.refundPercentage,
    }))
    .filter((tier) => daysBefore >= tier.startDay)
    .sort((a, b) => b.startDay - a.startDay)[0];
  const percent = match?.percent ?? 0;
  return {
    daysBefore,
    tierStartDay: match?.startDay ?? null,
    percent,
    amount: Math.round((totalCents * percent) / 100),
  };
}
