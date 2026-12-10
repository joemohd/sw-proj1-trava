import { describe, expect, it } from 'vitest';
import { hotelRefundTiers } from './payments.service.js';

// HTL-10, PAY-02: hotel policy tiers carry daysBeforeCheckIn next to daysBefore (additive)

describe('hotelRefundTiers (HTL-10, PAY-02)', () => {
  it('adds daysBeforeCheckIn with the same value as daysBefore, sorted by start day', () => {
    expect(
      hotelRefundTiers([
        { daysBeforeService: { startDay: 7 }, refundPercentage: 100 },
        { daysBeforeService: { startDay: 0 }, refundPercentage: 0 },
        { daysBeforeService: { startDay: 2 }, refundPercentage: 50 },
      ]),
    ).toEqual([
      { daysBefore: 0, refundPercentage: 0, daysBeforeCheckIn: 0 },
      { daysBefore: 2, refundPercentage: 50, daysBeforeCheckIn: 2 },
      { daysBefore: 7, refundPercentage: 100, daysBeforeCheckIn: 7 },
    ]);
  });

  it('returns an empty list when the hotel has no tiers', () => {
    expect(hotelRefundTiers(undefined)).toEqual([]);
    expect(hotelRefundTiers([])).toEqual([]);
  });
});
