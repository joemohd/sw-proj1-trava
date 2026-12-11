import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { BookingStatus, PassengerType, PaymentIntentStatus } from '../database/schemas/expense.schema.js';
import { CabinType, FlightStatus } from '../database/schemas/flight.schema.js';
import { NotificationType } from '../database/schemas/notification.schema.js';
import { ProviderStatus } from '../database/schemas/provider.schema.js';
import { FlightBookingsService } from './flight-bookings.service.js';

function chain<T>(result: T) {
  const q = {
    select: vi.fn(() => q),
    lean: vi.fn(() => q),
    exec: vi.fn().mockResolvedValue(result),
  };
  return q;
}

describe('FlightBookingsService lifecycle & notifications (GEN-11, PAY-03)', () => {
  const userId = new Types.ObjectId();
  const bookingId = new Types.ObjectId();
  const flightId = new Types.ObjectId();
  const airlineId = new Types.ObjectId();
  const fromAirportId = new Types.ObjectId();
  const toAirportId = new Types.ObjectId();
  const cityId = new Types.ObjectId();

  const buildService = (
    booking: Record<string, unknown>,
    flight: Record<string, unknown>,
    notificationsCreate = vi.fn().mockResolvedValue({}),
    refundsIssueAcross = vi.fn().mockResolvedValue([
      {
        _id: new Types.ObjectId(),
        bookingId,
        paymentIntentId: 'pi_1',
        stripeRefundId: 're_123',
        amount: 5000,
        currency: 'usd',
        status: 'succeeded',
        createdAt: new Date(),
      },
    ]),
  ) => {
    const bookingModel = {
      find: vi.fn(() => ({
        select: vi.fn(() => ({
          limit: vi.fn(() => ({
            lean: vi.fn(() => ({ exec: vi.fn().mockResolvedValue([]) })),
          })),
        })),
      })),
      findOne: vi.fn(() => chain(booking)),
      findOneAndUpdate: vi.fn(() => chain({ ...booking, status: BookingStatus.CANCELLED })),
    };
    const flightModel = {
      find: vi.fn(() => chain([flight])),
      updateOne: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }) })),
    };
    const airlineModel = {
      find: vi.fn(() =>
        chain([
          {
            _id: airlineId,
            name: 'Trava Air',
            iataCode: 'TA',
            status: ProviderStatus.ACTIVE,
            bagPolicy: { priceExtraBag: 2000, maxExtraBagCount: 2 },
            cancellationPolicies: [{ daysBeforeService: { startDay: 0 }, refundPercentage: 50 }],
          },
        ]),
      ),
    };
    const airportModel = {
      find: vi.fn(() =>
        chain([
          { _id: fromAirportId, iataCode: 'CAI', cityId },
          { _id: toAirportId, iataCode: 'JFK', cityId },
        ]),
      ),
    };
    const cityModel = {
      find: vi.fn(() => chain([{ _id: cityId, timeZone: 'UTC' }])),
    };

    const service = new FlightBookingsService(
      bookingModel as never,
      flightModel as never,
      airlineModel as never,
      airportModel as never,
      cityModel as never,
      { isTestMode: true } as never,
      { issueAcross: refundsIssueAcross } as never,
      { create: notificationsCreate } as never,
    );
    return { service, notificationsCreate };
  };

  it('transitions CONFIRMED flight booking to COMPLETED in response once arrival has passed (GEN-11)', async () => {
    const pastDeparture = new Date(Date.now() - 6 * 3600_000);
    const pastArrival = new Date(Date.now() - 2 * 3600_000);
    const booking = {
      _id: bookingId,
      userId,
      name: 'TA 101 CAI → JFK',
      reference: 'FLY123',
      status: BookingStatus.CONFIRMED,
      segments: [{ flightId, cabinName: CabinType.ECONOMY, seatPrice: 10000, seats: [{ passengerIndex: 0, row: 1, column: 'A' }] }],
      passengers: [
        {
          fullName: 'Ada Lovelace',
          dateOfBirth: new Date('1990-01-01T00:00:00.000Z'),
          type: PassengerType.ADULT,
          passportNumber: 'P12345',
          extraBagWeights: [],
        },
      ],
      fareTotal: 10000,
      baggageFee: 0,
      cost: 10000,
      payment: { paymentIntentId: 'pi_1', amount: 10000, currency: 'usd', status: PaymentIntentStatus.SUCCEEDED, lastError: null },
      createdAt: new Date(),
    };
    const flight = {
      _id: flightId,
      airlineId,
      number: '101',
      status: FlightStatus.SCHEDULED,
      departure: { airportId: fromAirportId, timestamp: pastDeparture },
      arrival: { airportId: toAirportId, timestamp: pastArrival },
      cabins: [],
      maxBagWeight: 23,
    };

    const { service } = buildService(booking, flight);
    const result = await service.findOneForUser(userId.toString(), bookingId.toString());

    expect(result.status).toBe(BookingStatus.COMPLETED);
    expect(result.reference).toBe('FLY123');
  });

  it('sends REFUND_ISSUED notification when user cancels a confirmed flight booking with refund (PAY-03)', async () => {
    const futureDeparture = new Date(Date.now() + 72 * 3600_000);
    const futureArrival = new Date(Date.now() + 78 * 3600_000);
    const booking = {
      _id: bookingId,
      userId,
      name: 'TA 101 CAI → JFK',
      reference: 'FLY123',
      status: BookingStatus.CONFIRMED,
      segments: [{ flightId, cabinName: CabinType.ECONOMY, seatPrice: 10000, seats: [{ passengerIndex: 0, row: 1, column: 'A' }] }],
      passengers: [
        {
          fullName: 'Ada Lovelace',
          dateOfBirth: new Date('1990-01-01T00:00:00.000Z'),
          type: PassengerType.ADULT,
          passportNumber: 'P12345',
          extraBagWeights: [],
        },
      ],
      fareTotal: 10000,
      baggageFee: 0,
      cost: 10000,
      payment: { paymentIntentId: 'pi_1', amount: 10000, currency: 'usd', status: PaymentIntentStatus.SUCCEEDED, lastError: null },
      createdAt: new Date(),
    };
    const flight = {
      _id: flightId,
      airlineId,
      number: '101',
      status: FlightStatus.SCHEDULED,
      departure: { airportId: fromAirportId, timestamp: futureDeparture },
      arrival: { airportId: toAirportId, timestamp: futureArrival },
      cabins: [],
      maxBagWeight: 23,
    };

    const { service, notificationsCreate } = buildService(booking, flight);
    await service.cancel(userId.toString(), bookingId.toString());

    expect(notificationsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        type: NotificationType.REFUND_ISSUED,
        metadata: expect.objectContaining({
          bookingId: bookingId.toString(),
          bookingType: 'flight',
          refundAmount: 5000,
        }),
      }),
    );
  });
});
