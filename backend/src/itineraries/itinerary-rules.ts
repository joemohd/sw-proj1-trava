const DAY_MS = 24 * 60 * 60 * 1000;

export function toUtcMidnight(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function dayDate(startDate: Date, dayNumber: number): Date {
  return new Date(toUtcMidnight(startDate).getTime() + (dayNumber - 1) * DAY_MS);
}

export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: Date, days: number): Date {
  return new Date(toUtcMidnight(date).getTime() + days * DAY_MS);
}

export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (from < 0 || from >= items.length || to < 0 || to >= items.length) {
    throw new RangeError('Position out of range.');
  }
  const copy = [...items];
  const [moved] = copy.splice(from, 1);
  copy.splice(to, 0, moved);
  return copy;
}

export interface CityGroup {
  index: number;
  cityId: string;
  firstDayNumber: number;
  lastDayNumber: number;
  dayCount: number;
  startDate: string;
  endDate: string;
}

export function cityGroups(startDate: Date, cityIds: readonly string[]): CityGroup[] {
  const groups: CityGroup[] = [];
  cityIds.forEach((cityId, position) => {
    const dayNumber = position + 1;
    const last = groups[groups.length - 1];
    if (last && last.cityId === cityId) {
      last.lastDayNumber = dayNumber;
      last.dayCount += 1;
      last.endDate = isoDate(dayDate(startDate, dayNumber));
    } else {
      groups.push({
        index: groups.length,
        cityId,
        firstDayNumber: dayNumber,
        lastDayNumber: dayNumber,
        dayCount: 1,
        startDate: isoDate(dayDate(startDate, dayNumber)),
        endDate: isoDate(dayDate(startDate, dayNumber)),
      });
    }
  });
  return groups;
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function convertAmount(
  amount: number,
  from: string,
  to: string,
  rates: Readonly<Record<string, number>>,
  base: string,
): number {
  if (from === to) {
    return amount;
  }
  let fromRate: number | undefined;
  if (from === base) {
    fromRate = 1;
  } else {
    fromRate = rates[from];
  }
  let toRate: number | undefined;
  if (to === base) {
    toRate = 1;
  } else {
    toRate = rates[to];
  }
  if (!fromRate) {
    throw new MissingRateError(from);
  }
  if (!toRate) {
    throw new MissingRateError(to);
  }
  return (amount / fromRate) * toRate;
}

export class MissingRateError extends Error {
  constructor(public readonly currency: string) {
    super(`No exchange rate available for ${currency}.`);
  }
}

type SummaryCategory =
  | 'food'
  | 'accommodation'
  | 'inCityTransport'
  | 'activities'
  | 'intercityTransport';

const SUMMARY_CATEGORIES: SummaryCategory[] = [
  'food',
  'accommodation',
  'inCityTransport',
  'activities',
  'intercityTransport',
];

export interface MoneyLine {
  dayIndex: number;
  category: SummaryCategory;
  amount: number;
  currency: string;
}

type CategoryTotals = Record<SummaryCategory, number>;

function emptyTotals(): CategoryTotals {
  return { food: 0, accommodation: 0, inCityTransport: 0, activities: 0, intercityTransport: 0 };
}

export interface DayBudgetBreakdown {
  dayIndex: number;
  byCategory: CategoryTotals;
  total: number;
}

export interface BudgetBreakdown {
  byCategory: CategoryTotals;
  byDay: DayBudgetBreakdown[];
  total: number;
}

export function aggregateBudget(
  dayCount: number,
  lines: readonly MoneyLine[],
  convert: (amount: number, currency: string) => number,
): BudgetBreakdown {
  const byCategory = emptyTotals();
  const byDay = Array.from({ length: dayCount }, (_, dayIndex) => ({
    dayIndex,
    byCategory: emptyTotals(),
    total: 0,
  }));

  for (const line of lines) {
    const value = convert(line.amount, line.currency);
    byCategory[line.category] += value;
    const day = byDay[line.dayIndex];
    if (day) {
      day.byCategory[line.category] += value;
      day.total += value;
    }
  }

  const round = (totals: CategoryTotals): CategoryTotals =>
    Object.fromEntries(
      SUMMARY_CATEGORIES.map((category) => [category, roundMoney(totals[category])]),
    ) as CategoryTotals;

  const total = SUMMARY_CATEGORIES.reduce((sum, category) => sum + byCategory[category], 0);
  return {
    byCategory: round(byCategory),
    byDay: byDay.map((day) => ({ ...day, byCategory: round(day.byCategory), total: roundMoney(day.total) })),
    total: roundMoney(total),
  };
}
