import type { HotelCity } from "@/lib/api";

const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function todayIsoUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function isIsoDate(value: string | null | undefined): value is string {
  if (!value || !ISO_DATE.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function utcMidnight(value: string): number {
  return Date.parse(`${value.slice(0, 10)}T00:00:00Z`);
}

function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.max(0, Math.round((utcMidnight(checkOut) - utcMidnight(checkIn)) / DAY_MS));
}

function daysUntil(date: string, today: string = todayIsoUtc()): number {
  return Math.floor((utcMidnight(date) - utcMidnight(today)) / DAY_MS);
}

export interface StayErrors {
  checkIn?: string;
  checkOut?: string;
}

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

export interface ResolvedDestination {
  city?: string;
  country?: string;
}

export function resolveDestination(
  query: string | null | undefined,
  cities: HotelCity[],
): ResolvedDestination {
  const text = query?.trim();
  if (!text) {
    return {};
  }
  const candidates = [text, text.split(",")[0].trim()].filter(Boolean);
  for (const candidate of candidates) {
    const lower = candidate.toLowerCase();
    const city = cities.find((item) => item.name.toLowerCase() === lower);
    if (city) {
      return { city: city.name };
    }
    const country = cities.find((item) => item.countryName.toLowerCase() === lower);
    if (country) {
      return { country: country.countryName };
    }
  }
  return { city: candidates[candidates.length - 1] };
}

export interface RefundTierLike {
  daysBefore?: number;
  daysBeforeCheckIn?: number;
  refundPercentage: number;
}

export interface RefundPreview {
  daysBefore: number;
  tierStartDay: number | null;
  percent: number;
  amount: number;
}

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
