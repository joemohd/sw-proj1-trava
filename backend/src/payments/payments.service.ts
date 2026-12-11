import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import Stripe from 'stripe';
import {
  BookingStatus,
  FlightBooking,
  HotelBooking,
  Payment,
  PaymentIntentStatus,
} from '../database/schemas/expense.schema.js';
import { Flight } from '../database/schemas/flight.schema.js';
import { Airline, Hotel, Room } from '../database/schemas/provider.schema.js';
import { FLIGHT_CHANGE_PURPOSE } from '../flight-bookings/flight-bookings.constants.js';
import { FlightBookingsService } from '../flight-bookings/flight-bookings.service.js';
import { NotificationType } from '../database/schemas/notification.schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import {
  BookingPoliciesResponseDto,
  BookingType,
  CreatePaymentDto,
  PaymentResponseDto,
  ProviderPoliciesDto,
  RefundTierDto,
  RetryPaymentDto,
  TestPaymentMethod,
} from './dto/payment.dto.js';
import { RefundsService } from './refunds.service.js';
import { MIN_CHARGE_CENTS, PLATFORM_CURRENCY, StripeService } from './stripe.service.js';

interface BookingRecord {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  status: BookingStatus;
  cost: number;
  name?: string;
  reference?: string;
  payment: Payment | null;
  policiesAcceptedAt: Date | null;
  holdExpiresAt?: Date | null;
}

interface DaysBeforeServiceThreshold {
  startDay: number;
}

interface Tier {
  daysBeforeService: DaysBeforeServiceThreshold;
  refundPercentage: number;
}

export interface WebhookReceivedResponse {
  received: true;
}

interface BookingStatusLean {
  status: BookingStatus;
}

interface BookingPaymentMatch {
  type: BookingType;
  booking: BookingRecord;
}

interface FlightSegmentRefLean {
  flightId: Types.ObjectId;
}

interface FlightBookingSegmentsLean {
  segments: FlightSegmentRefLean[];
}

interface FlightAirlineLean {
  airlineId: Types.ObjectId;
  maxBagWeight?: number;
}

interface AirlineBagPolicyLean {
  priceExtraBag: number;
  maxExtraBagCount: number;
}

interface AirlinePoliciesLean {
  _id: Types.ObjectId;
  name: string;
  cancellationPolicies: Tier[];
  bagPolicy: AirlineBagPolicyLean;
}

interface HotelBookingRoomRefLean {
  roomId: Types.ObjectId;
}

interface HotelBookingRoomsLean {
  rooms: HotelBookingRoomRefLean[];
}

interface RoomHotelLean {
  hotelId: Types.ObjectId;
}

interface HotelCheckingPolicyLean {
  checkInTime: number;
  checkOutTime: number;
}

interface HotelPoliciesLean {
  _id: Types.ObjectId;
  name: string;
  cancellationPolicies: Tier[];
  checkingPolicy?: HotelCheckingPolicyLean;
}

const BOOKING_NOT_FOUND = 'Booking not found.';
const PAYMENT_NOT_FOUND = 'Payment not found.';
const RETRYABLE = [
  PaymentIntentStatus.REQUIRES_PAYMENT_METHOD,
  PaymentIntentStatus.REQUIRES_CONFIRMATION,
  PaymentIntentStatus.REQUIRES_ACTION,
];

const isBookingType = (value: unknown): value is BookingType => value === 'flight' || value === 'hotel';
const minutesToTime = (minutes: number | undefined | null) => {
  if (minutes === undefined || minutes === null) {
    return null;
  }
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};
const tiers = (policies: Tier[] | undefined): RefundTierDto[] =>
  [...(policies ?? [])]
    .sort((a, b) => a.daysBeforeService.startDay - b.daysBeforeService.startDay)
    .map((tier) => ({ daysBefore: tier.daysBeforeService.startDay, refundPercentage: tier.refundPercentage }));

export const hotelRefundTiers = (policies: Tier[] | undefined): RefundTierDto[] =>
  tiers(policies).map(({ daysBefore, refundPercentage }) => ({ daysBefore, refundPercentage, daysBeforeCheckIn: daysBefore }));

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectModel(FlightBooking.name) private readonly flightBookingModel: Model<FlightBooking>,
    @InjectModel(HotelBooking.name) private readonly hotelBookingModel: Model<HotelBooking>,
    @InjectModel(Flight.name) private readonly flightModel: Model<Flight>,
    @InjectModel(Airline.name) private readonly airlineModel: Model<Airline>,
    @InjectModel(Hotel.name) private readonly hotelModel: Model<Hotel>,
    @InjectModel(Room.name) private readonly roomModel: Model<Room>,
    private readonly flightBookingsService: FlightBookingsService,
    private readonly stripeService: StripeService,
    private readonly refundsService: RefundsService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  async getPolicies(userId: string, type: BookingType, bookingId: string): Promise<BookingPoliciesResponseDto> {
    const booking = await this.loadOwned(userId, type, bookingId);
    return this.policiesOf(type, booking);
  }

  async acceptPolicies(userId: string, type: BookingType, bookingId: string): Promise<BookingPoliciesResponseDto> {
    const booking = await this.loadOwned(userId, type, bookingId);
    this.assertPayable(booking);
    if (!booking.policiesAcceptedAt) {
      await this.model(type)
        .updateOne(
          { _id: booking._id, status: BookingStatus.PENDING_PAYMENT, policiesAcceptedAt: null },
          { $set: { policiesAcceptedAt: new Date() } },
        )
        .exec();
    }
    return this.policiesOf(type, await this.loadOwned(userId, type, bookingId));
  }

  async create(userId: string, dto: CreatePaymentDto): Promise<PaymentResponseDto> {
    const booking = await this.loadOwned(userId, dto.bookingType, dto.bookingId);
    this.assertPayable(booking);
    if (!booking.policiesAcceptedAt) {
      throw new ConflictException('Accept the booking policies first (POST /api/bookings/:type/:id/accept-policies).');
    }
    if (booking.cost < MIN_CHARGE_CENTS) {
      throw new BadRequestException('The booking total is below the minimum charge of 0.50 USD.');
    }

    let intent: Stripe.PaymentIntent;
    if (booking.payment && booking.payment.status !== PaymentIntentStatus.CANCELED) {
      intent = await this.retrieve(booking.payment.paymentIntentId);
    } else {
      intent = await this.stripeService.call('start the payment', () =>
        this.stripeService.stripe.paymentIntents.create(
          {
            amount: booking.cost,
            currency: PLATFORM_CURRENCY,
            automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
            metadata: { bookingId: booking._id.toString(), bookingType: dto.bookingType, userId },
            description: `${dto.bookingType} booking ${booking._id.toString()}`,
          },
          { idempotencyKey: `pay-${dto.bookingType}-${booking._id.toString()}` },
        ),
      );
      await this.model(dto.bookingType)
        .updateOne(
          { _id: booking._id, status: BookingStatus.PENDING_PAYMENT },
          { $set: { payment: { paymentIntentId: intent.id, amount: intent.amount, currency: intent.currency, status: intent.status, lastError: null } } },
        )
        .exec();
    }

    if (dto.testPaymentMethod && RETRYABLE.includes(intent.status as PaymentIntentStatus)) {
      intent = await this.confirmWithTestMethod(intent.id, dto.testPaymentMethod);
    }
    await this.applyIntent(intent);
    return this.toResponse(dto.bookingType, booking._id, intent);
  }

  async retry(userId: string, paymentId: string, dto: RetryPaymentDto): Promise<PaymentResponseDto> {
    const { type, booking } = await this.findByPayment(userId, paymentId);
    let intent = await this.retrieve(paymentId);
    await this.applyIntent(intent);
    if (intent.status === PaymentIntentStatus.SUCCEEDED) {
      throw new ConflictException('This payment already succeeded.');
    }
    this.assertPayable(await this.loadOwned(userId, type, booking._id.toString()));
    if (!RETRYABLE.includes(intent.status as PaymentIntentStatus)) {
      throw new ConflictException(`This payment can't be retried now (Stripe status: ${intent.status}).`);
    }
    if (dto.testPaymentMethod) {
      intent = await this.confirmWithTestMethod(intent.id, dto.testPaymentMethod);
      await this.applyIntent(intent);
    }
    return this.toResponse(type, booking._id, intent);
  }

  async findOne(userId: string, paymentId: string): Promise<PaymentResponseDto> {
    const { type, booking } = await this.findByPayment(userId, paymentId);
    try {
      const intent = await this.retrieve(paymentId);
      await this.applyIntent(intent);
      return this.toResponse(type, booking._id, intent);
    } catch (error) {
      let message: string;
      if (error instanceof Error) {
        message = error.message;
      } else {
        message = String(error);
      }
      this.logger.warn(`Showing stored status of ${paymentId}: ${message}`);
      return this.toResponse(type, booking._id, null);
    }
  }

  async handleWebhook(rawBody: Buffer | undefined, signature: string | undefined): Promise<WebhookReceivedResponse> {
    const secret = this.stripeService.webhookSecret;
    if (!secret) {
      throw new ServiceUnavailableException('Webhooks are not set up: STRIPE_WEBHOOK_SECRET is missing in .env.');
    }
    if (!rawBody || !signature) {
      throw new BadRequestException('Missing Stripe signature or body.');
    }

    let event: Stripe.Event;
    try {
      event = this.stripeService.stripe.webhooks.constructEvent(rawBody, signature, secret);
    } catch (error) {
      let message: string;
      if (error instanceof Error) {
        message = error.message;
      } else {
        message = String(error);
      }
      throw new BadRequestException(`Invalid Stripe signature: ${message}`);
    }

    const eventType: string = event.type;
    if (eventType.startsWith('payment_intent.')) {
      await this.applyIntent(event.data.object as unknown as Stripe.PaymentIntent);
    } else if (['refund.created', 'refund.updated', 'refund.failed', 'charge.refund.updated'].includes(eventType)) {
      await this.refundsService.syncFromStripe(event.data.object as unknown as Stripe.Refund);
    }
    return { received: true };
  }

  private async applyIntent(intent: Stripe.PaymentIntent): Promise<void> {
    if (intent.metadata?.purpose === FLIGHT_CHANGE_PURPOSE) {
      await this.flightBookingsService.applyChangePayment(intent);
      return;
    }
    const type = intent.metadata?.bookingType;
    const bookingId = intent.metadata?.bookingId;
    if (!isBookingType(type) || !bookingId || !isValidObjectId(bookingId)) {
      this.logger.warn(`PaymentIntent ${intent.id} has no booking in its metadata; ignored.`);
      return;
    }
    const model = this.model(type);
    const booking = await model
      .findOneAndUpdate(
        { _id: bookingId, 'payment.paymentIntentId': intent.id },
        { $set: { 'payment.status': intent.status, 'payment.lastError': intent.last_payment_error?.message ?? null } },
        { returnDocument: 'after' },
      )
      .lean<BookingRecord>()
      .exec();
    if (!booking || intent.status !== PaymentIntentStatus.SUCCEEDED) {
      return;
    }
    if (booking.status === BookingStatus.CONFIRMED || booking.status === BookingStatus.COMPLETED) {
      return;
    }

    if (intent.amount_received !== booking.cost || intent.currency !== PLATFORM_CURRENCY) {
      this.logger.error(`PaymentIntent ${intent.id} paid ${intent.amount_received} ${intent.currency} but booking ${bookingId} costs ${booking.cost}; not confirmed.`);
      return;
    }

    let confirmed: boolean;
    if (type === 'flight') {
      confirmed = await this.flightBookingsService.confirmPaid(booking._id);
    } else {
      confirmed = await this.confirmHotel(booking._id);
    }
    if (confirmed) {
      this.logger.log(`${type} booking ${bookingId} confirmed by payment ${intent.id}.`);
      await this.sendBookingConfirmedNotification(type, booking);
      return;
    }
    const current = await model.findById(booking._id).select('status').lean<BookingStatusLean>().exec();
    if (current?.status === BookingStatus.CONFIRMED || current?.status === BookingStatus.COMPLETED) {
      return;
    }
    this.logger.warn(`Payment ${intent.id} arrived after the hold of ${type} booking ${bookingId} ended; refunding in full.`);
    await this.refundsService.issue({
      bookingId: booking._id,
      bookingType: type,
      userId: booking.userId,
      paymentIntentId: intent.id,
      amount: intent.amount_received,
    });
  }

  private async sendBookingConfirmedNotification(type: BookingType, booking: BookingRecord): Promise<void> {
    if (!this.notificationsService) {
      return;
    }
    let kindLabel: string;
    if (type === 'flight') {
      kindLabel = 'Flight booking';
    } else {
      kindLabel = 'Hotel reservation';
    }
    let refPart = '';
    if (booking.reference) {
      refPart = ` (Ref: ${booking.reference})`;
    }
    let namePart = '';
    if (booking.name) {
      namePart = ` for ${booking.name}`;
    }
    try {
      await this.notificationsService.create({
        userId: booking.userId,
        type: NotificationType.BOOKING_CONFIRMED,
        title: `${kindLabel} confirmed`,
        message: `Your ${kindLabel.toLowerCase()}${namePart}${refPart} is confirmed.`,
        metadata: {
          bookingType: type,
          bookingId: booking._id.toString(),
          reference: booking.reference ?? null,
        },
      });
    } catch (error) {
      this.logger.warn(
        `Failed to send confirmation notification for ${type} booking ${booking._id.toString()}: ${String(error)}`,
      );
    }
  }

  private async confirmHotel(bookingId: Types.ObjectId): Promise<boolean> {
    const result = await this.hotelBookingModel
      .updateOne(
        {
          _id: bookingId,
          status: BookingStatus.PENDING_PAYMENT,
          $or: [{ holdExpiresAt: { $exists: false } }, { holdExpiresAt: null }, { holdExpiresAt: { $gt: new Date() } }],
        },
        { $set: { status: BookingStatus.CONFIRMED, holdExpiresAt: null } },
      )
      .exec();
    return result.modifiedCount === 1;
  }

  private async confirmWithTestMethod(paymentIntentId: string, paymentMethod: TestPaymentMethod): Promise<Stripe.PaymentIntent> {
    if (!this.stripeService.isTestMode) {
      throw new BadRequestException('testPaymentMethod only works with a Stripe test key (sk_test_...).');
    }
    try {
      return await this.stripeService.stripe.paymentIntents.confirm(paymentIntentId, { payment_method: paymentMethod });
    } catch (error) {
      if (error instanceof Stripe.errors.StripeCardError) {
        return this.retrieve(paymentIntentId);
      }
      if (error instanceof Stripe.errors.StripeError) {
        throw new BadRequestException(`Stripe: ${error.message}`);
      }
      throw error;
    }
  }

  private retrieve(paymentIntentId: string): Promise<Stripe.PaymentIntent> {
    return this.stripeService.call('read the payment', () => this.stripeService.stripe.paymentIntents.retrieve(paymentIntentId));
  }

  private model(type: BookingType): Model<BookingRecord> {
    if (type === 'flight') {
      return this.flightBookingModel as unknown as Model<BookingRecord>;
    }
    return this.hotelBookingModel as unknown as Model<BookingRecord>;
  }

  private async loadOwned(userId: string, type: BookingType, bookingId: string): Promise<BookingRecord> {
    if (!isValidObjectId(bookingId)) {
      throw new NotFoundException(BOOKING_NOT_FOUND);
    }
    const userObjectId = new Types.ObjectId(userId);
    if (type === 'flight') {
      await this.flightBookingsService.expireOverdueHolds({ userId: userObjectId });
    }
    const booking = await this.model(type).findOne({ _id: bookingId, userId: userObjectId }).lean<BookingRecord>().exec();
    if (!booking) {
      throw new NotFoundException(BOOKING_NOT_FOUND);
    }
    return booking;
  }

  private async findByPayment(userId: string, paymentId: string): Promise<BookingPaymentMatch> {
    const userObjectId = new Types.ObjectId(userId);
    for (const type of ['flight', 'hotel'] as const) {
      const booking = await this.model(type)
        .findOne({ userId: userObjectId, 'payment.paymentIntentId': paymentId })
        .lean<BookingRecord>()
        .exec();
      if (booking) {
        return { type, booking };
      }
    }
    throw new NotFoundException(PAYMENT_NOT_FOUND);
  }

  private assertPayable(booking: BookingRecord): void {
    if (booking.status !== BookingStatus.PENDING_PAYMENT) {
      throw new ConflictException(`This booking is ${booking.status}, so it can't be paid.`);
    }
    if (booking.holdExpiresAt && booking.holdExpiresAt <= new Date()) {
      throw new ConflictException('The 10-minute hold on this booking has expired. Please book again.');
    }
  }

  private async toResponse(type: BookingType, bookingId: Types.ObjectId, intent: Stripe.PaymentIntent | null): Promise<PaymentResponseDto> {
    const booking = await this.model(type).findById(bookingId).lean<BookingRecord>().exec();
    if (!booking?.payment) {
      throw new NotFoundException(PAYMENT_NOT_FOUND);
    }
    let clientSecret: string | null = null;
    if (booking.status === BookingStatus.PENDING_PAYMENT) {
      clientSecret = intent?.client_secret ?? null;
    }
    let holdExpiresAt: string | null = null;
    if (booking.holdExpiresAt) {
      holdExpiresAt = booking.holdExpiresAt.toISOString();
    }
    return {
      id: booking.payment.paymentIntentId,
      bookingType: type,
      bookingId: booking._id.toString(),
      amount: booking.payment.amount,
      currency: booking.payment.currency,
      status: booking.payment.status,
      bookingStatus: booking.status,
      clientSecret,
      lastError: booking.payment.lastError,
      holdExpiresAt,
    };
  }

  private async policiesOf(type: BookingType, booking: BookingRecord): Promise<BookingPoliciesResponseDto> {
    let providers: ProviderPoliciesDto[];
    if (type === 'flight') {
      providers = await this.airlinePolicies(booking._id);
    } else {
      providers = await this.hotelPolicies(booking._id);
    }
    let acceptedAt: string | null = null;
    if (booking.policiesAcceptedAt) {
      acceptedAt = booking.policiesAcceptedAt.toISOString();
    }
    return {
      bookingType: type,
      bookingId: booking._id.toString(),
      accepted: Boolean(booking.policiesAcceptedAt),
      acceptedAt,
      providers,
    };
  }

  private async airlinePolicies(bookingId: Types.ObjectId): Promise<ProviderPoliciesDto[]> {
    const booking = await this.flightBookingModel.findById(bookingId).select('segments').lean<FlightBookingSegmentsLean>().exec();
    const flights = await this.flightModel
      .find({ _id: { $in: (booking?.segments ?? []).map((segment) => segment.flightId) } })
      .select('airlineId maxBagWeight')
      .lean<FlightAirlineLean[]>()
      .exec();
    const airlines = await this.airlineModel
      .find({ _id: { $in: flights.map((flight) => flight.airlineId) } })
      .select('name cancellationPolicies bagPolicy')
      .lean<AirlinePoliciesLean[]>()
      .exec();
    return airlines.map((airline) => ({
      providerType: 'airline' as const,
      providerId: airline._id.toString(),
      name: airline.name,
      cancellationTiers: tiers(airline.cancellationPolicies),
      baggage: {
        priceExtraBag: airline.bagPolicy?.priceExtraBag ?? 0,
        maxExtraBagCount: airline.bagPolicy?.maxExtraBagCount ?? 0,
        maxBagWeightKg: flights.find((flight) => flight.airlineId.equals(airline._id))?.maxBagWeight ?? null,
      },
    }));
  }

  private async hotelPolicies(bookingId: Types.ObjectId): Promise<ProviderPoliciesDto[]> {
    const booking = await this.hotelBookingModel.findById(bookingId).select('rooms').lean<HotelBookingRoomsLean>().exec();
    const room = await this.roomModel.findById(booking?.rooms?.[0]?.roomId).select('hotelId').lean<RoomHotelLean>().exec();
    let hotel: HotelPoliciesLean | null = null;
    if (room) {
      hotel = await this.hotelModel
        .findById(room.hotelId)
        .select('name cancellationPolicies checkingPolicy')
        .lean<HotelPoliciesLean>()
        .exec();
    }
    if (!hotel) {
      return [];
    }
    return [
      {
        providerType: 'hotel',
        providerId: hotel._id.toString(),
        name: hotel.name,
        cancellationTiers: hotelRefundTiers(hotel.cancellationPolicies),
        checkInTime: minutesToTime(hotel.checkingPolicy?.checkInTime),
        checkOutTime: minutesToTime(hotel.checkingPolicy?.checkOutTime),
      },
    ];
  }
}
