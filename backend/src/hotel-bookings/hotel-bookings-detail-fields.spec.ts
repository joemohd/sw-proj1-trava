import { describe, expect, it, vi } from 'vitest';
import { Types, type Model } from 'mongoose';
import { BookingStatus } from '../database/schemas/expense.schema.js';
import { HotelBookingsService } from './hotel-bookings.service.js';

// HTL-18, HTL-20, PAY-03: additive reservation fields (per-room details, holdExpiresAt, refund, pendingPayment)

const userId = new Types.ObjectId();
const hotelId = new Types.ObjectId();
const roomA = new Types.ObjectId();
const roomB = new Types.ObjectId();
const typeA = new Types.ObjectId();
const user = { id: userId.toString(), role: 'user', status: 'active', isVerified: true } as never;

const exec = <T>(value: T) => ({ exec: vi.fn().mockResolvedValue(value) });
const lean = <T>(value: T) => ({ lean: vi.fn().mockReturnValue(exec(value)) });
const day = 24 * 60 * 60 * 1000;
const midnight = (offsetDays: number) => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + offsetDays * day);
};

function booking(overrides: Record<string, unknown> = {}) {
  return {
    _id: new Types.ObjectId(),
    userId,
    status: BookingStatus.CONFIRMED,
    startDate: midnight(10),
    nightsCount: 3,
    cost: 148_500,
    holdExpiresAt: null,
    policiesAcceptedAt: null,
    payment: null,
    review: null,
    rooms: [
      { roomId: roomA, pricePerNight: 21_000, guestAges: [18, 18] },
      { roomId: roomB, pricePerNight: 28_500, guestAges: [18, 8] },
    ],
    ...overrides,
  };
}

function setup({ bookings = [] as unknown[], one = null as unknown, refund = null as unknown } = {}) {
  const bookingModel = {
    find: vi.fn().mockReturnValue({ sort: vi.fn().mockReturnValue(exec(bookings)) }),
    findById: vi.fn().mockReturnValue(exec(one)),
  };
  const roomModel = {
    find: vi.fn().mockReturnValue(
      lean([
        { _id: roomA, hotelId, number: 101, roomTypeId: typeA },
        { _id: roomB, hotelId, number: 201 },
      ]),
    ),
  };
  const hotelModel = { find: vi.fn().mockReturnValue(lean([{ _id: hotelId, name: 'Caldera Limestone Suites' }])) };
  const roomTypeModel = {
    find: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue(lean([{ _id: typeA, name: 'Cave Courtyard Room' }])) }),
  };
  const refundsService = { findForBooking: vi.fn().mockResolvedValue(refund) };
  const service = new HotelBookingsService(
    bookingModel as unknown as Model<never>,
    hotelModel as unknown as Model<never>,
    roomModel as unknown as Model<never>,
    roomTypeModel as unknown as Model<never>,
    refundsService as never,
  );
  return { service, refundsService };
}

describe('GET /api/hotel-bookings/:id — additive detail fields (HTL-20, HTL-18, PAY-03)', () => {
  it('adds per-room number, type, price, adults and child ages next to roomId/guests', async () => {
    const doc = booking();
    const { service } = setup({ one: doc });
    const detail = await service.getMine(doc._id.toString(), user);
    expect(detail.rooms).toEqual([
      { roomId: roomA.toString(), guests: 2, number: 101, type: 'Cave Courtyard Room', pricePerNight: 21_000, adults: 2, childAges: [], price: 63_000 },
      { roomId: roomB.toString(), guests: 2, number: 201, type: null, pricePerNight: 28_500, adults: 1, childAges: [8], price: 85_500 },
    ]);
    expect(detail.guests).toEqual({ adults: 3, children: 1, total: 4 });
  });

  it('returns holdExpiresAt for a pending hold and null once confirmed', async () => {
    const expires = new Date(Date.now() + 5 * 60_000);
    const pending = booking({ status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: expires });
    expect((await setup({ one: pending }).service.getMine(pending._id.toString(), user)).holdExpiresAt).toEqual(expires);
    const confirmed = booking();
    expect((await setup({ one: confirmed }).service.getMine(confirmed._id.toString(), user)).holdExpiresAt).toBeNull();
  });

  it('includes the cancellation refund when one exists, else null', async () => {
    const doc = booking({ status: BookingStatus.CANCELLED });
    const refundId = new Types.ObjectId();
    const refund = {
      _id: refundId,
      bookingType: 'hotel',
      bookingId: doc._id,
      amount: 74_250,
      currency: 'usd',
      status: 'succeeded',
      failureReason: null,
      createdAt: new Date('2026-12-01T00:00:00Z'),
    };
    const { service, refundsService } = setup({ one: doc, refund });
    const detail = await service.getMine(doc._id.toString(), user);
    expect(refundsService.findForBooking).toHaveBeenCalledWith(doc._id);
    expect(detail.refund).toMatchObject({ id: refundId.toString(), amount: 74_250, currency: 'usd', status: 'Refunded' });

    const none = booking();
    expect((await setup({ one: none }).service.getMine(none._id.toString(), user)).refund).toBeNull();
  });

  it("still returns 404 for another user's reservation", async () => {
    const doc = booking({ userId: new Types.ObjectId() });
    await expect(setup({ one: doc }).service.getMine(doc._id.toString(), user)).rejects.toThrow('Reservation not found.');
  });
});

describe('GET /api/hotel-bookings — pendingPayment group (HTL-18, HTL-20)', () => {
  it('lists holds still inside their 10 minutes under pendingPayment and keeps lapsed holds out', async () => {
    const active = booking({ status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: new Date(Date.now() + 4 * 60_000) });
    const lapsed = booking({ status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: new Date(Date.now() - 60_000) });
    const upcoming = booking();
    const past = booking({ startDate: midnight(-10) });
    const cancelled = booking({ status: BookingStatus.CANCELLED });
    const { service } = setup({ bookings: [active, lapsed, upcoming, past, cancelled] });

    const groups = await service.listMine(user);
    expect(Object.keys(groups)).toEqual(['pendingPayment', 'upcoming', 'past', 'cancelled']);
    expect(groups.pendingPayment.map((b) => b.id)).toEqual([active._id.toString()]);
    expect(groups.pendingPayment[0].status).toBe(BookingStatus.PENDING_PAYMENT);
    expect(groups.upcoming.map((b) => b.id)).toEqual([upcoming._id.toString()]);
    expect(groups.past.map((b) => b.id)).toEqual([past._id.toString()]);
    expect(groups.cancelled.map((b) => b.id)).toEqual([cancelled._id.toString()]);
  });

  it('returns an empty pendingPayment array when there are no active holds', async () => {
    const { service } = setup({ bookings: [booking()] });
    expect((await service.listMine(user)).pendingPayment).toEqual([]);
  });
});
