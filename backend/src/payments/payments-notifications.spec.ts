import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { BookingStatus, PaymentIntentStatus } from '../database/schemas/expense.schema.js';
import { NotificationType } from '../database/schemas/notification.schema.js';
import { PaymentsService } from './payments.service.js';

describe('PaymentsService notifications (FLT-23, HTL-17, GEN-01)', () => {
  it('sends BOOKING_CONFIRMED notification when a flight booking payment succeeds', async () => {
    const userId = new Types.ObjectId();
    const bookingId = new Types.ObjectId();
    const bookingDoc = {
      _id: bookingId,
      userId,
      status: BookingStatus.PENDING_PAYMENT,
      cost: 25000,
      name: 'CAI -> JFK',
      reference: 'AB12CD',
      payment: {
        paymentIntentId: 'pi_test_1',
        amount: 25000,
        currency: 'usd',
        status: PaymentIntentStatus.REQUIRES_PAYMENT_METHOD,
        lastError: null,
      },
      policiesAcceptedAt: new Date(),
    };

    const flightBookingModel = {
      findOneAndUpdate: vi.fn(() => ({
        lean: () => ({ exec: vi.fn().mockResolvedValue(bookingDoc) }),
      })),
    };
    const hotelBookingModel = {};
    const flightBookingsService = {
      confirmPaid: vi.fn().mockResolvedValue(true),
    };
    const stripeService = {
      isTestMode: true,
      webhookSecret: 'whsec_test',
      stripe: {
        webhooks: {
          constructEvent: vi.fn().mockReturnValue({
            type: 'payment_intent.succeeded',
            data: {
              object: {
                id: 'pi_test_1',
                status: PaymentIntentStatus.SUCCEEDED,
                amount_received: 25000,
                currency: 'usd',
                metadata: { bookingType: 'flight', bookingId: bookingId.toString() },
              },
            },
          }),
        },
      },
    };
    const notificationsService = {
      create: vi.fn().mockResolvedValue({}),
    };

    const service = new PaymentsService(
      flightBookingModel as never,
      hotelBookingModel as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      flightBookingsService as never,
      stripeService as never,
      {} as never,
      notificationsService as never,
    );

    await service.handleWebhook(Buffer.from('{}'), 'sig');

    expect(notificationsService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        type: NotificationType.BOOKING_CONFIRMED,
        title: 'Flight booking confirmed',
        metadata: {
          bookingType: 'flight',
          bookingId: bookingId.toString(),
          reference: 'AB12CD',
        },
      }),
    );
  });

  it('sends BOOKING_CONFIRMED notification when a hotel reservation payment succeeds', async () => {
    const userId = new Types.ObjectId();
    const bookingId = new Types.ObjectId();
    const bookingDoc = {
      _id: bookingId,
      userId,
      status: BookingStatus.PENDING_PAYMENT,
      cost: 40000,
      name: 'Nile Palace',
      reference: 'HT99ZZ',
      payment: {
        paymentIntentId: 'pi_test_2',
        amount: 40000,
        currency: 'usd',
        status: PaymentIntentStatus.REQUIRES_PAYMENT_METHOD,
        lastError: null,
      },
      policiesAcceptedAt: new Date(),
    };

    const hotelBookingModel = {
      findOneAndUpdate: vi.fn(() => ({
        lean: () => ({ exec: vi.fn().mockResolvedValue(bookingDoc) }),
      })),
      updateOne: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }) })),
    };
    const stripeService = {
      isTestMode: true,
      webhookSecret: 'whsec_test',
      stripe: {
        webhooks: {
          constructEvent: vi.fn().mockReturnValue({
            type: 'payment_intent.succeeded',
            data: {
              object: {
                id: 'pi_test_2',
                status: PaymentIntentStatus.SUCCEEDED,
                amount_received: 40000,
                currency: 'usd',
                metadata: { bookingType: 'hotel', bookingId: bookingId.toString() },
              },
            },
          }),
        },
      },
    };
    const notificationsService = {
      create: vi.fn().mockResolvedValue({}),
    };

    const service = new PaymentsService(
      {} as never,
      hotelBookingModel as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      stripeService as never,
      {} as never,
      notificationsService as never,
    );

    await service.handleWebhook(Buffer.from('{}'), 'sig');

    expect(notificationsService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        type: NotificationType.BOOKING_CONFIRMED,
        title: 'Hotel reservation confirmed',
        metadata: {
          bookingType: 'hotel',
          bookingId: bookingId.toString(),
          reference: 'HT99ZZ',
        },
      }),
    );
  });
});
