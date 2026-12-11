import { randomInt } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import Stripe from 'stripe';
import { Airport } from '../database/schemas/airport.schema.js';
import { City } from '../database/schemas/city.schema.js';
import {
  BookingStatus,
  FlightBooking,
  FlightSegment,
  PassengerType,
  PaymentIntentStatus,
  PendingFlightChange,
} from '../database/schemas/expense.schema.js';
import { CabinType, Flight, FlightStatus, SeatAvailability } from '../database/schemas/flight.schema.js';
import { Airline, ProviderStatus } from '../database/schemas/provider.schema.js';
import { buildTextPdf, PdfLine } from '../common/pdf/simple-pdf.js';
import { utcToLocal } from '../flights/flight-time.js';
import { daysBeforeService, refundAmount, refundPercentage } from '../payments/refund-policy.js';
import { RefundResponseDto } from '../payments/dto/payment.dto.js';
import type { TestPaymentMethod } from '../payments/dto/payment.dto.js';
import { RefundSource, RefundsService, toRefundResponse } from '../payments/refunds.service.js';
import { MIN_CHARGE_CENTS, PLATFORM_CURRENCY, StripeService } from '../payments/stripe.service.js';
import { NotificationType } from '../database/schemas/notification.schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PAGE_SIZE } from '../flights/flights.constants.js';
import { BOOKING_GROUPS, BookingGroup, bookingListPipeline, GroupPages } from './booking-list.js';
import {
  assertBaggage,
  assertPassengerMix,
  assertUniquePassports,
  baggageFee,
  bookingName,
  generateReference,
  infantFare,
  isReferenceVisible,
  normalizePassport,
  passengerTypeOn,
  pickSeats,
  SeatCoordinate,
  segmentFare,
} from './booking-rules.js';
import { ChangeFlightDto, ChangeFlightResponseDto, ChangePaymentDto } from './dto/change-flight.dto.js';
import { CreateFlightBookingDto } from './dto/create-flight-booking.dto.js';
import {
  BookingAirportDto,
  CancellationQuoteDto,
  CancelFlightBookingResponseDto,
  FlightBookingListResponseDto,
  FlightBookingResponseDto,
} from './dto/flight-booking-response.dto.js';
import { ListFlightBookingsQueryDto } from './dto/list-flight-bookings.dto.js';
import { SeatAssignmentInputDto, SelectSeatDto } from './dto/select-seat.dto.js';
import {
  FLIGHT_CHANGE_PURPOSE,
  HOLD_MINUTES,
  HOLD_SWEEP_BATCH_SIZE,
  MAX_HOLD_RETRIES,
  REFERENCE_ATTEMPTS,
} from './flight-bookings.constants.js';

interface FlightRecord extends Flight {
  _id: Types.ObjectId;
}

interface AirlineBagPolicy {
  priceExtraBag: number;
  maxExtraBagCount: number;
}

interface CancellationPolicyDaysRange {
  startDay: number;
  endDay?: number | null;
}

interface AirlineCancellationPolicy {
  daysBeforeService: CancellationPolicyDaysRange;
  refundPercentage: number;
}

interface AirlineRecord {
  _id: Types.ObjectId;
  name: string;
  iataCode: string;
  status: ProviderStatus;
  bagPolicy: AirlineBagPolicy;
  cancellationPolicies: AirlineCancellationPolicy[];
}

interface AirportRecord {
  _id: Types.ObjectId;
  iataCode: string;
  cityId: Types.ObjectId;
}

interface CityRecord {
  _id: Types.ObjectId;
  timeZone?: string;
}

interface BookingRecord extends FlightBooking {
  _id: Types.ObjectId;
}

interface AirportContext {
  iataCode: string;
  timeZone: string;
}

interface BookingContext {
  flights: Map<string, FlightRecord>;
  airlines: Map<string, AirlineRecord>;
  airports: Map<string, AirportContext>;
}

interface HeldSegment {
  flightId: Types.ObjectId;
  cabinName: CabinType;
  seats: SeatCoordinate[];
}

interface MongoDuplicateKeyError {
  code?: number;
  keyPattern?: Record<string, unknown>;
}

interface CountAggregateRow {
  count: number;
}

interface HoldExpiryScope {
  flightIds?: Types.ObjectId[];
  userId?: Types.ObjectId;
}

interface ObjectIdRecord {
  _id: Types.ObjectId;
}

interface BookingOwnerRecord {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
}

interface ExtraPaymentInput {
  paymentIntentId: string;
  amount: number;
}

interface RefundChangeResult {
  refunds: ChangeFlightResponseDto['refunds'];
  refundError: string | null;
}

interface PassengerSeatSelection {
  passengerIndex: number;
  row: number;
  column: string;
}

interface SegmentSeatPlan {
  segmentIndex: number;
  flight: FlightRecord;
  cabinName: CabinType;
  nextSeats: PassengerSeatSelection[];
  seatsToAcquire: SeatCoordinate[];
  seatsToRelease: SeatCoordinate[];
}

interface ETicketDocument {
  fileName: string;
  pdf: Buffer;
}

interface OwnedBookingContext {
  booking: BookingRecord;
  context: BookingContext;
}

interface FlightStopPoint {
  airportId: Types.ObjectId;
  timestamp: Date;
}

const BOOKING_NOT_FOUND = 'Flight booking not found.';

const isDuplicateReferenceError = (error: unknown) => {
  const mongoError = error as MongoDuplicateKeyError | null;
  return mongoError?.code === 11000 && Boolean(mongoError.keyPattern?.reference);
};

const isOpenForBooking = (flight: FlightRecord) =>
  flight.status === FlightStatus.SCHEDULED && flight.departure.timestamp > new Date();

@Injectable()
export class FlightBookingsService {
  private readonly logger = new Logger(FlightBookingsService.name);

  random: (max: number) => number = randomInt;

  constructor(
    @InjectModel(FlightBooking.name) private readonly bookingModel: Model<FlightBooking>,
    @InjectModel(Flight.name) private readonly flightModel: Model<Flight>,
    @InjectModel(Airline.name) private readonly airlineModel: Model<Airline>,
    @InjectModel(Airport.name) private readonly airportModel: Model<Airport>,
    @InjectModel(City.name) private readonly cityModel: Model<City>,
    private readonly stripeService: StripeService,
    private readonly refundsService: RefundsService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  async create(userId: string, dto: CreateFlightBookingDto): Promise<FlightBookingResponseDto> {
    if (dto.segments.length === 2 && dto.segments[0].flightId === dto.segments[1].flightId) {
      throw new BadRequestException('The return flight must be a different flight from the outbound one.');
    }
    const flightIds = dto.segments.map((segment) => new Types.ObjectId(segment.flightId));

    await this.expireOverdueHolds({ flightIds });

    const context = await this.loadContext(flightIds);
    const segments = dto.segments.map((segmentDto, index) => {
      let label: string;
      if (index === 0) {
        label = 'the outbound flight';
      } else {
        label = 'the return flight';
      }
      const flight = context.flights.get(segmentDto.flightId);
      if (!flight) {
        throw new NotFoundException(`Flight ${segmentDto.flightId} not found.`);
      }
      const airline = context.airlines.get(flight.airlineId.toString());
      if (!isOpenForBooking(flight)) {
        let flightStatusText: string;
        if (flight.status === FlightStatus.SCHEDULED) {
          flightStatusText = 'departed';
        } else {
          flightStatusText = flight.status;
        }
        throw new ConflictException(`${capitalize(label)} is ${flightStatusText}, so it can't be booked.`);
      }
      if (airline?.status !== ProviderStatus.ACTIVE) {
        throw new ConflictException(`The airline of ${label} is not active, so it can't be booked.`);
      }
      const cabin = flight.cabins.find((candidate) => candidate.name === segmentDto.cabinName);
      if (!cabin) {
        throw new BadRequestException(`${capitalize(label)} has no ${segmentDto.cabinName} cabin.`);
      }
      return { flight, airline, cabin, label };
    });
    const [outbound, inbound] = segments;
    if (inbound) {
      assertReturnTrip(outbound.flight, inbound.flight);
    }

    const departureZone = this.airportOf(context, outbound.flight.departure.airportId).timeZone;
    const departureDate = utcToLocal(outbound.flight.departure.timestamp, departureZone).slice(0, 10);
    const types = dto.passengers.map((passenger, index) =>
      passengerTypeOn(passenger.dateOfBirth, departureDate, `Passenger ${index + 1}`),
    );
    assertPassengerMix(types);
    assertUniquePassports(dto.passengers.map((passenger) => passenger.passportNumber));

    const bags = dto.passengers.map((passenger) => passenger.extraBagWeights ?? []);
    const extraBags = bags.reduce((count, weights) => count + weights.length, 0);
    let totalBaggageFee = 0;
    for (const { flight, airline, cabin, label } of segments) {
      let cabinBagWeightLimit: number;
      if (cabin.freeBagWeight > 0) {
        cabinBagWeightLimit = cabin.freeBagWeight;
      } else {
        cabinBagWeightLimit = flight.maxBagWeight;
      }
      assertBaggage(bags, { maxExtraBagCount: airline.bagPolicy.maxExtraBagCount, maxBagWeight: cabinBagWeightLimit }, label);
      totalBaggageFee += baggageFee(airline.bagPolicy.priceExtraBag, extraBags);
    }

    const seatedIndexes = types.flatMap((type, index) => {
      if (type === PassengerType.INFANT) {
        return [];
      }
      return [index];
    });
    const infants = types.length - seatedIndexes.length;
    const fareTotal = segments.reduce((sum, { cabin }) => sum + segmentFare(cabin.seatPrice, seatedIndexes.length, infants), 0);

    const held: HeldSegment[] = [];
    try {
      for (const [index, { flight, cabin, label }] of segments.entries()) {
        const requestedSeats = dto.segments[index]?.seats;
        let seats: SeatCoordinate[];
        if (requestedSeats !== undefined) {
          seats = await this.holdRequestedSeats(flight, cabin, requestedSeats, seatedIndexes.length, label);
        } else {
          seats = await this.holdSeats(flight, cabin.name, seatedIndexes.length, label);
        }
        held.push({ flightId: flight._id, cabinName: cabin.name, seats });
      }
    } catch (error) {
      await this.releaseHeld(held);
      throw error;
    }

    let booking: BookingRecord;
    try {
      booking = await this.saveWithUniqueReference({
        userId: new Types.ObjectId(userId),
        name: bookingName(
          segments.map(({ flight, airline }) => ({
            airlineCode: airline.iataCode,
            number: flight.number,
            from: this.airportOf(context, flight.departure.airportId).iataCode,
            to: this.airportOf(context, flight.arrival.airportId).iataCode,
          })),
        ),
        expenseType: 'flight_booking',
        status: BookingStatus.PENDING_PAYMENT,
        segments: held.map((segment, index) => ({
          flightId: segment.flightId,
          cabinName: segment.cabinName,
          seatPrice: segments[index].cabin.seatPrice,
          seats: segment.seats.map((seat, k) => ({ passengerIndex: seatedIndexes[k], ...seat })),
        })),
        passengers: dto.passengers.map((passenger, index) => ({
          fullName: passenger.fullName,
          dateOfBirth: new Date(`${passenger.dateOfBirth}T00:00:00.000Z`),
          type: types[index],
          passportNumber: normalizePassport(passenger.passportNumber),
          extraBagWeights: bags[index],
        })),
        fareTotal,
        baggageFee: totalBaggageFee,
        cost: fareTotal + totalBaggageFee,
        holdExpiresAt: new Date(Date.now() + HOLD_MINUTES * 60_000),
      });
    } catch (error) {
      await this.releaseHeld(held);
      throw error;
    }

    return this.toResponse(booking, context);
  }

  async listForUser(userId: string, query: ListFlightBookingsQueryDto): Promise<FlightBookingListResponseDto> {
    const userObjectId = new Types.ObjectId(userId);
    await this.expireOverdueHolds({ userId: userObjectId });

    const pages: GroupPages = {
      upcoming: query.upcomingPage ?? 1,
      past: query.pastPage ?? 1,
      cancelled: query.cancelledPage ?? 1,
    };
    const [result] = await this.bookingModel
      .aggregate<Record<string, unknown[]>>(
        bookingListPipeline(userObjectId, pages, new Date(), this.flightModel.collection.collectionName),
      )
      .exec();

    const groupItems = (group: BookingGroup) => (result?.[group] ?? []) as BookingRecord[];
    const allBookings = BOOKING_GROUPS.flatMap(groupItems);
    const context = await this.loadContext(allBookings.flatMap((booking) => booking.segments.map((segment) => segment.flightId)));

    const page = (group: BookingGroup) => ({
      items: groupItems(group).map((booking) => this.toResponse(booking, context)),
      page: pages[group],
      pageSize: PAGE_SIZE,
      total: ((result?.[`${group}Total`] ?? []) as CountAggregateRow[])[0]?.count ?? 0,
    });
    return { upcoming: page('upcoming'), past: page('past'), cancelled: page('cancelled') };
  }

  async findOneForUser(userId: string, bookingId: string): Promise<FlightBookingResponseDto> {
    if (!isValidObjectId(bookingId)) {
      throw new NotFoundException(BOOKING_NOT_FOUND);
    }
    const userObjectId = new Types.ObjectId(userId);
    await this.expireOverdueHolds({ userId: userObjectId });

    const found = await this.bookingModel
      .findOne({ _id: bookingId, userId: userObjectId })
      .lean<BookingRecord>()
      .exec();
    if (!found) {
      throw new NotFoundException(BOOKING_NOT_FOUND);
    }
    const booking = await this.refreshPendingChange(found);

    const context = await this.loadContext(booking.segments.map((segment) => segment.flightId));
    const refundRecords = await this.refundsService.findAllForBooking(booking._id);
    const refunds = refundRecords.map(toRefundResponse);
    return this.toResponse(booking, context, refunds);
  }

  async expireOverdueHolds(scope: HoldExpiryScope = {}): Promise<number> {
    const overdue = { status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: { $lte: new Date() } };
    const filter: Record<string, unknown> = { ...overdue };
    if (scope.flightIds) {
      filter['segments.flightId'] = { $in: scope.flightIds };
    }
    if (scope.userId) {
      filter.userId = scope.userId;
    }
    const candidates = await this.bookingModel
      .find(filter)
      .select('_id')
      .limit(HOLD_SWEEP_BATCH_SIZE)
      .lean<ObjectIdRecord[]>()
      .exec();

    let expired = 0;
    for (const { _id } of candidates) {
      const booking = await this.bookingModel
        .findOneAndUpdate({ _id, ...overdue }, { $set: { status: BookingStatus.EXPIRED } }, { returnDocument: 'after' })
        .select('segments payment')
        .lean<Pick<BookingRecord, '_id' | 'segments' | 'payment'>>()
        .exec();
      if (!booking) {
        continue;
      }
      await this.releaseHeld(booking.segments);
      if (booking.payment && booking.payment.status !== PaymentIntentStatus.SUCCEEDED) {
        await this.cancelPaymentIntent(booking.payment.paymentIntentId);
      }
      expired += 1;
    }
    return expired + (await this.expireOverdueChanges(scope));
  }

  private async expireOverdueChanges(scope: HoldExpiryScope): Promise<number> {
    const filter: Record<string, unknown> = {
      'pendingChange.holdExpiresAt': { $lte: new Date() },
    };
    if (scope.flightIds) {
      filter['pendingChange.segment.flightId'] = { $in: scope.flightIds };
    }
    if (scope.userId) {
      filter.userId = scope.userId;
    }
    const overdue = await this.bookingModel
      .find(filter)
      .select('userId pendingChange')
      .limit(HOLD_SWEEP_BATCH_SIZE)
      .lean<Pick<BookingRecord, '_id' | 'userId' | 'pendingChange'>[]>()
      .exec();
    let dropped = 0;
    for (const booking of overdue) {
      if (booking.pendingChange && (await this.discardPendingChange(booking._id, booking.userId, booking.pendingChange))) {
        dropped += 1;
      }
    }
    return dropped;
  }

  async confirmPaid(bookingId: Types.ObjectId): Promise<boolean> {
    const booking = await this.bookingModel
      .findOneAndUpdate(
        { _id: bookingId, status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: { $gt: new Date() } },
        { $set: { status: BookingStatus.CONFIRMED, holdExpiresAt: null } },
        { returnDocument: 'after' },
      )
      .select('segments')
      .lean<Pick<BookingRecord, '_id' | 'segments'>>()
      .exec();
    if (!booking) {
      return false;
    }
    for (const { flightId, cabinName, seats } of booking.segments) {
      if (!seats.length) {
        continue;
      }
      await this.flightModel
        .updateOne(
          { _id: flightId },
          { $set: { 'cabins.$[cabin].seats.$[seat].availability': SeatAvailability.BOOKED } },
          { arrayFilters: seatArrayFilters(cabinName, seats, SeatAvailability.HELD) },
        )
        .exec();
    }
    return true;
  }

  async cancellationQuote(userId: string, bookingId: string): Promise<CancellationQuoteDto> {
    const { booking, context } = await this.loadOwned(userId, bookingId);
    return this.quote(booking, context);
  }

  async cancel(userId: string, bookingId: string): Promise<CancelFlightBookingResponseDto> {
    const { booking, context } = await this.loadOwned(userId, bookingId);
    const quote = this.quote(booking, context);
    if (!quote.cancellable) {
      throw new ConflictException(quote.reason);
    }

    const cancelled = await this.bookingModel
      .findOneAndUpdate(
        { _id: booking._id, userId: booking.userId, status: BookingStatus.CONFIRMED },
        { $set: { status: BookingStatus.CANCELLED } },
        { returnDocument: 'after' },
      )
      .lean<BookingRecord>()
      .exec();
    if (!cancelled) {
      throw new ConflictException('This booking was already cancelled.');
    }
    if (cancelled.pendingChange) {
      await this.discardPendingChange(cancelled._id, cancelled.userId, cancelled.pendingChange);
    }

    for (const { flightId, cabinName, seats } of cancelled.segments) {
      if (!seats.length) {
        continue;
      }
      await this.flightModel
        .updateOne(
          { _id: flightId },
          { $set: { 'cabins.$[cabin].seats.$[seat].availability': SeatAvailability.AVAILABLE } },
          { arrayFilters: seatArrayFilters(cabinName, seats, SeatAvailability.BOOKED) },
        )
        .exec();
    }

    let refund: CancelFlightBookingResponseDto['refund'] = null;
    let refundError: string | null = null;
    if (quote.refundAmount > 0 && cancelled.payment) {
      try {
        const [saved] = await this.refundsService.issueAcross(
          { bookingId: cancelled._id, bookingType: 'flight', userId: cancelled.userId },
          paymentSources(cancelled),
          quote.refundAmount,
        );
        if (saved) {
          refund = toRefundResponse(saved);
        } else {
          refund = null;
        }
      } catch (error) {
        if (error instanceof Error) {
          refundError = error.message;
        } else {
          refundError = String(error);
        }
        this.logger.error(`Refund for cancelled flight booking ${cancelled._id.toString()} failed: ${refundError}`);
      }
    }

    await this.notifyCancellation(cancelled, quote, refund, refundError);

    return {
      booking: this.toResponse(cancelled, context),
      refundPercentage: quote.refundPercentage,
      refundAmount: quote.refundAmount,
      refund,
      refundError,
    };
  }

  async changeFlight(userId: string, bookingId: string, dto: ChangeFlightDto): Promise<ChangeFlightResponseDto> {
    if (dto.testPaymentMethod && !this.stripeService.isTestMode) {
      throw new BadRequestException('testPaymentMethod only works with a Stripe test key (sk_test_...).');
    }
    const { booking } = await this.loadOwned(userId, bookingId);
    if (booking.status !== BookingStatus.CONFIRMED || booking.payment?.status !== PaymentIntentStatus.SUCCEEDED) {
      throw new ConflictException(`Only confirmed, paid bookings can be changed (this one is ${booking.status}).`);
    }
    const segmentIndex = dto.segmentIndex ?? 0;
    const current = booking.segments[segmentIndex];
    if (!current) {
      throw new BadRequestException('This booking has no return flight to change.');
    }
    if (current.flightId.equals(dto.flightId)) {
      throw new BadRequestException('The booking is already on this flight.');
    }

    const newFlightId = new Types.ObjectId(dto.flightId);
    await this.expireOverdueHolds({ flightIds: [newFlightId] });
    const context = await this.loadContext([...booking.segments.map((segment) => segment.flightId), newFlightId]);
    const oldFlight = context.flights.get(current.flightId.toString());
    const newFlight = context.flights.get(dto.flightId);
    if (!newFlight) {
      throw new NotFoundException(`Flight ${dto.flightId} not found.`);
    }
    if (!oldFlight || oldFlight.departure.timestamp <= new Date()) {
      throw new ConflictException('This flight has already departed, so it can no longer be changed.');
    }
    assertSameRoute(oldFlight, newFlight);
    if (!newFlight.airlineId.equals(oldFlight.airlineId)) {
      throw new BadRequestException('The new flight must be with the same airline.');
    }
    if (!isOpenForBooking(newFlight)) {
      let newFlightStatusText: string;
      if (newFlight.status === FlightStatus.SCHEDULED) {
        newFlightStatusText = 'departed';
      } else {
        newFlightStatusText = newFlight.status;
      }
      throw new ConflictException(`The new flight is ${newFlightStatusText}, so it can't be booked.`);
    }
    const airline = context.airlines.get(newFlight.airlineId.toString());
    if (airline?.status !== ProviderStatus.ACTIVE) {
      throw new ConflictException("The airline is not active, so the new flight can't be booked.");
    }
    const cabin = newFlight.cabins.find((candidate) => candidate.name === current.cabinName);
    if (!cabin) {
      throw new BadRequestException(`The new flight has no ${current.cabinName} cabin.`);
    }

    const flights = booking.segments.map((segment, index) => {
      if (index === segmentIndex) {
        return newFlight;
      }
      return context.flights.get(segment.flightId.toString());
    });
    if (flights[0] && flights[1]) {
      assertReturnTrip(flights[0], flights[1]);
    }

    if (segmentIndex === 0) {
      const departureZone = this.airportOf(context, newFlight.departure.airportId).timeZone;
      const departureDate = utcToLocal(newFlight.departure.timestamp, departureZone).slice(0, 10);
      booking.passengers.forEach((passenger, index) => {
        const type = passengerTypeOn(passenger.dateOfBirth.toISOString().slice(0, 10), departureDate, `Passenger ${index + 1}`);
        if (type !== passenger.type) {
          throw new BadRequestException(
            `Passenger ${index + 1} would travel as ${type} instead of ${passenger.type} on the new date. Please make a new booking instead.`,
          );
        }
      });
    }
    let maxBagWeight: number;
    if (cabin.freeBagWeight > 0) {
      maxBagWeight = cabin.freeBagWeight;
    } else {
      maxBagWeight = newFlight.maxBagWeight;
    }
    assertBaggage(
      booking.passengers.map((passenger) => passenger.extraBagWeights ?? []),
      {
        maxExtraBagCount: airline.bagPolicy.maxExtraBagCount,
        maxBagWeight,
      },
      'the new flight',
    );

    const infants = booking.passengers.filter((passenger) => passenger.type === PassengerType.INFANT).length;
    const seated = current.seats.length;
    const fareDifference = segmentFare(cabin.seatPrice, seated, infants) - segmentFare(current.seatPrice, seated, infants);
    if (fareDifference > 0 && fareDifference < MIN_CHARGE_CENTS) {
      throw new ConflictException('The fare difference is below the minimum card charge of 0.50 USD, so it cannot be paid.');
    }

    if (booking.pendingChange) {
      await this.discardPendingChange(booking._id, booking.userId, booking.pendingChange);
    }

    const seats = await this.holdSeats(newFlight, cabin.name, seated, 'the new flight');
    const held: HeldSegment = { flightId: newFlight._id, cabinName: cabin.name, seats };
    const segment: FlightSegment = {
      flightId: newFlight._id,
      cabinName: cabin.name,
      seatPrice: cabin.seatPrice,
      seats: seats.map((seat, k) => ({ passengerIndex: current.seats[k].passengerIndex, ...seat })),
    };
    const fareTotal = booking.fareTotal + fareDifference;
    const changeId = new Types.ObjectId();

    if (fareDifference <= 0) {
      let changed: BookingRecord | null;
      try {
        changed = await this.commitChange(
          booking,
          { [`segments.${segmentIndex}.flightId`]: current.flightId, pendingChange: null },
          { segmentIndex, segment, fareTotal },
          null,
        );
      } catch (error) {
        await this.releaseHeld([held]);
        throw error;
      }
      if (!changed) {
        await this.releaseHeld([held]);
        throw new ConflictException('The booking was changed or cancelled at the same time. Please try again.');
      }
      const { refunds, refundError } = await this.refundChange(changed, changeId, -fareDifference);
      return { outcome: 'changed', fareDifference, booking: this.toResponse(changed, context), payment: null, refunds, refundError };
    }

    let intent: Stripe.PaymentIntent;
    try {
      intent = await this.stripeService.call('start the payment', () =>
        this.stripeService.stripe.paymentIntents.create(
          {
            amount: fareDifference,
            currency: PLATFORM_CURRENCY,
            automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
            metadata: {
              bookingId: booking._id.toString(),
              bookingType: 'flight',
              userId,
              purpose: FLIGHT_CHANGE_PURPOSE,
              changeId: changeId.toString(),
            },
            description: `flight change of booking ${booking._id.toString()}`,
          },
          { idempotencyKey: `change-${changeId.toString()}` },
        ),
      );
    } catch (error) {
      await this.releaseHeld([held]);
      throw error;
    }

    const pendingChange: PendingFlightChange = {
      changeId,
      segmentIndex,
      segment,
      fareTotal,
      amountDue: fareDifference,
      paymentIntentId: intent.id,
      paymentStatus: intent.status as PaymentIntentStatus,
      lastError: null,
      holdExpiresAt: new Date(Date.now() + HOLD_MINUTES * 60_000),
    };
    const saved = await this.bookingModel
      .updateOne({ _id: booking._id, status: BookingStatus.CONFIRMED, pendingChange: null }, { $set: { pendingChange } })
      .exec();
    if (saved.modifiedCount !== 1) {
      await this.releaseHeld([held]);
      await this.cancelPaymentIntent(intent.id);
      throw new ConflictException('The booking was changed or cancelled at the same time. Please try again.');
    }

    if (dto.testPaymentMethod) {
      intent = await this.confirmTestPayment(intent.id, dto.testPaymentMethod);
      await this.applyChangePayment(intent);
    }
    const after = await this.bookingModel.findById(booking._id).lean<BookingRecord>().exec();
    if (!after) {
      throw new NotFoundException(BOOKING_NOT_FOUND);
    }
    const paid = (after.extraPayments ?? []).some((extra) => extra.paymentIntentId === intent.id);
    let clientSecret: string | null;
    if (paid) {
      clientSecret = null;
    } else {
      clientSecret = intent.client_secret ?? null;
    }
    const payment: ChangePaymentDto = {
      paymentIntentId: intent.id,
      amount: fareDifference,
      status: intent.status as PaymentIntentStatus,
      clientSecret,
      lastError: intent.last_payment_error?.message ?? null,
      holdExpiresAt: pendingChange.holdExpiresAt.toISOString(),
    };
    let outcome: ChangeFlightResponseDto['outcome'];
    if (paid) {
      outcome = 'changed';
    } else {
      outcome = 'payment_required';
    }
    return {
      outcome,
      fareDifference,
      booking: this.toResponse(after, context),
      payment,
      refunds: [],
      refundError: null,
    };
  }

  async applyChangePayment(intent: Stripe.PaymentIntent): Promise<void> {
    const { bookingId, changeId } = intent.metadata ?? {};
    if (!bookingId || !changeId || !isValidObjectId(bookingId) || !isValidObjectId(changeId)) {
      this.logger.warn(`Flight change PaymentIntent ${intent.id} has no booking or change in its metadata; ignored.`);
      return;
    }
    const changeObjectId = new Types.ObjectId(changeId);
    const booking = await this.bookingModel
      .findOneAndUpdate(
        { _id: bookingId, 'pendingChange.changeId': changeObjectId, 'pendingChange.paymentIntentId': intent.id },
        { $set: { 'pendingChange.paymentStatus': intent.status, 'pendingChange.lastError': intent.last_payment_error?.message ?? null } },
        { returnDocument: 'after' },
      )
      .lean<BookingRecord>()
      .exec();
    if (intent.status !== PaymentIntentStatus.SUCCEEDED) {
      return;
    }

    const pending = booking?.pendingChange;
    if (booking && pending) {
      if (intent.amount_received !== pending.amountDue || intent.currency !== PLATFORM_CURRENCY) {
        this.logger.error(`Change payment ${intent.id} paid ${intent.amount_received} ${intent.currency} but ${pending.amountDue} was due; not applied.`);
        return;
      }
      const changed = await this.commitChange(
        booking,
        { 'pendingChange.changeId': changeObjectId, 'pendingChange.holdExpiresAt': { $gt: new Date() } },
        pending,
        { paymentIntentId: intent.id, amount: intent.amount_received },
      );
      if (changed) {
        this.logger.log(`Flight booking ${bookingId} changed after payment ${intent.id}.`);
        return;
      }
      await this.discardPendingChange(booking._id, booking.userId, { ...pending, paymentStatus: PaymentIntentStatus.SUCCEEDED });
      return;
    }

    if (await this.bookingModel.exists({ _id: bookingId, 'extraPayments.paymentIntentId': intent.id }).exec()) {
      return;
    }
    const owner = await this.bookingModel.findById(bookingId).select('userId').lean<BookingOwnerRecord>().exec();
    if (!owner) {
      return;
    }
    this.logger.warn(`Change payment ${intent.id} arrived after the change of booking ${bookingId} was dropped; refunding in full.`);
    await this.refundsService.issue({
      bookingId: owner._id,
      bookingType: 'flight',
      userId: owner.userId,
      paymentIntentId: intent.id,
      amount: intent.amount_received,
      changeId: changeObjectId,
    });
  }

  private async commitChange(
    booking: BookingRecord,
    guard: Record<string, unknown>,
    change: Pick<PendingFlightChange, 'segmentIndex' | 'segment' | 'fareTotal'>,
    extraPayment: ExtraPaymentInput | null,
  ): Promise<BookingRecord | null> {
    const segments = booking.segments.map((segment, index) => {
      if (index === change.segmentIndex) {
        return change.segment;
      }
      return segment;
    });
    const context = await this.loadContext(segments.map((segment) => segment.flightId));
    const name = bookingName(
      segments.map((segment) => {
        const flight = context.flights.get(segment.flightId.toString());
        if (!flight) {
          return {
            airlineCode: '??',
            number: '?',
            from: '???',
            to: '???',
          };
        }
        return {
          airlineCode: context.airlines.get(flight.airlineId.toString())?.iataCode ?? '??',
          number: flight.number ?? '?',
          from: this.airportOf(context, flight.departure.airportId).iataCode,
          to: this.airportOf(context, flight.arrival.airportId).iataCode,
        };
      }),
    );
    const update: Record<string, unknown> = {
      $set: {
        [`segments.${change.segmentIndex}`]: change.segment,
        fareTotal: change.fareTotal,
        cost: change.fareTotal + booking.baggageFee,
        name,
        pendingChange: null,
      },
    };
    if (extraPayment) {
      update.$push = { extraPayments: extraPayment };
    }
    const before = await this.bookingModel
      .findOneAndUpdate(
        { _id: booking._id, status: BookingStatus.CONFIRMED, ...guard },
        update,
        { returnDocument: 'before' },
      )
      .lean<BookingRecord>()
      .exec();
    if (!before) {
      return null;
    }

    const newSegment = change.segment;
    await this.flightModel
      .updateOne(
        { _id: newSegment.flightId },
        { $set: { 'cabins.$[cabin].seats.$[seat].availability': SeatAvailability.BOOKED } },
        { arrayFilters: seatArrayFilters(newSegment.cabinName, newSegment.seats, SeatAvailability.HELD) },
      )
      .exec();
    const oldSegment = before.segments[change.segmentIndex];
    if (oldSegment?.seats.length) {
      await this.flightModel
        .updateOne(
          { _id: oldSegment.flightId },
          { $set: { 'cabins.$[cabin].seats.$[seat].availability': SeatAvailability.AVAILABLE } },
          { arrayFilters: seatArrayFilters(oldSegment.cabinName, oldSegment.seats, SeatAvailability.BOOKED) },
        )
        .exec();
    }
    return this.bookingModel.findById(booking._id).lean<BookingRecord>().exec();
  }

  private async discardPendingChange(bookingId: Types.ObjectId, userId: Types.ObjectId, pending: PendingFlightChange): Promise<boolean> {
    const result = await this.bookingModel
      .updateOne({ _id: bookingId, 'pendingChange.changeId': pending.changeId }, { $set: { pendingChange: null } })
      .exec();
    if (result.modifiedCount !== 1) {
      return false;
    }
    await this.releaseHeld([{ flightId: pending.segment.flightId, cabinName: pending.segment.cabinName, seats: pending.segment.seats }]);
    if (pending.paymentStatus !== PaymentIntentStatus.SUCCEEDED) {
      await this.cancelPaymentIntent(pending.paymentIntentId);
      return true;
    }
    try {
      await this.refundsService.issue({
        bookingId,
        bookingType: 'flight',
        userId,
        paymentIntentId: pending.paymentIntentId,
        amount: pending.amountDue,
        changeId: pending.changeId,
      });
    } catch (error) {
      let message: string;
      if (error instanceof Error) {
        message = error.message;
      } else {
        message = String(error);
      }
      this.logger.error(`Refund of dropped flight change ${pending.changeId.toString()} failed: ${message}`);
    }
    return true;
  }

  private async refundChange(
    booking: BookingRecord,
    changeId: Types.ObjectId,
    amount: number,
  ): Promise<RefundChangeResult> {
    if (amount <= 0) {
      return { refunds: [], refundError: null };
    }
    try {
      const issued = await this.refundsService.issueAcross(
        { bookingId: booking._id, bookingType: 'flight', userId: booking.userId, changeId },
        paymentSources(booking),
        amount,
      );
      if (issued.length > 0) {
        await this.notifyChangeRefund(booking, changeId, amount);
      }
      return { refunds: issued.map(toRefundResponse), refundError: null };
    } catch (error) {
      let message: string;
      if (error instanceof Error) {
        message = error.message;
      } else {
        message = String(error);
      }
      this.logger.error(`Refund for the flight change of booking ${booking._id.toString()} failed: ${message}`);
      return { refunds: [], refundError: message };
    }
  }

  private async notifyCancellation(
    booking: BookingRecord,
    quote: CancellationQuoteDto,
    refund: CancelFlightBookingResponseDto['refund'],
    refundError: string | null,
  ): Promise<void> {
    if (!this.notificationsService) {
      return;
    }
    let label = 'your flight';
    if (booking.name) {
      label = booking.name;
    }
    let refSuffix = '';
    if (booking.reference) {
      refSuffix = ` (Ref: ${booking.reference})`;
    }
    let refundNote: string;
    let type: NotificationType = NotificationType.BOOKING_CANCELLED;
    if (quote.refundAmount <= 0) {
      refundNote = 'No refund applies under the airline cancellation policy.';
    } else if (refundError) {
      refundNote = 'The refund could not be processed. Check your booking for next steps.';
    } else if (refund) {
      type = NotificationType.REFUND_ISSUED;
      const dollars = (quote.refundAmount / 100).toFixed(2);
      refundNote = `A refund of USD ${dollars} (${quote.refundPercentage}%) has been initiated.`;
    } else {
      refundNote = 'Your refund has not been initiated yet.';
    }
    try {
      await this.notificationsService.create({
        userId: booking.userId,
        type,
        title: `Flight booking ${label} cancelled`,
        message: `Your flight booking for ${label}${refSuffix} has been cancelled. ${refundNote}`,
        metadata: {
          bookingId: booking._id.toString(),
          bookingType: 'flight',
          reference: booking.reference ?? null,
          refundPercentage: quote.refundPercentage,
          refundAmount: quote.refundAmount,
          refundId: refund?.id ?? null,
        },
      });
    } catch (error) {
      this.logger.warn(`Failed to send cancellation notification for flight booking ${booking._id.toString()}: ${String(error)}`);
    }
  }

  private async notifyChangeRefund(booking: BookingRecord, changeId: Types.ObjectId, amount: number): Promise<void> {
    if (!this.notificationsService) {
      return;
    }
    let refSuffix = '';
    if (booking.reference) {
      refSuffix = ` (Ref: ${booking.reference})`;
    }
    const dollars = (amount / 100).toFixed(2);
    try {
      await this.notificationsService.create({
        userId: booking.userId,
        type: NotificationType.REFUND_ISSUED,
        title: 'Flight change refund issued',
        message: `A fare-difference refund of USD ${dollars} has been initiated for your flight booking${refSuffix}.`,
        metadata: {
          bookingId: booking._id.toString(),
          bookingType: 'flight',
          changeId: changeId.toString(),
          reference: booking.reference ?? null,
          refundAmount: amount,
        },
      });
    } catch (error) {
      this.logger.warn(`Failed to send change refund notification for flight booking ${booking._id.toString()}: ${String(error)}`);
    }
  }

  private async confirmTestPayment(paymentIntentId: string, paymentMethod: TestPaymentMethod): Promise<Stripe.PaymentIntent> {
    try {
      return await this.stripeService.stripe.paymentIntents.confirm(paymentIntentId, { payment_method: paymentMethod });
    } catch (error) {
      if (error instanceof Stripe.errors.StripeCardError) {
        return this.stripeService.call('read the payment', () => this.stripeService.stripe.paymentIntents.retrieve(paymentIntentId));
      }
      if (error instanceof Stripe.errors.StripeError) {
        throw new BadRequestException(`Stripe: ${error.message}`);
      }
      throw error;
    }
  }

  private async refreshPendingChange(booking: BookingRecord): Promise<BookingRecord> {
    const pending = booking.pendingChange;
    if (!pending || pending.paymentStatus === PaymentIntentStatus.SUCCEEDED) {
      return booking;
    }
    try {
      await this.applyChangePayment(await this.stripeService.stripe.paymentIntents.retrieve(pending.paymentIntentId));
      return (await this.bookingModel.findById(booking._id).lean<BookingRecord>().exec()) ?? booking;
    } catch (error) {
      let message: string;
      if (error instanceof Error) {
        message = error.message;
      } else {
        message = String(error);
      }
      this.logger.warn(`Could not refresh change payment ${pending.paymentIntentId}: ${message}`);
      return booking;
    }
  }

  async selectSeat(userId: string, bookingId: string, dto: SelectSeatDto): Promise<FlightBookingResponseDto> {
    let rawInputs: SeatAssignmentInputDto[];
    if (dto.seats?.length) {
      rawInputs = dto.seats;
    } else {
      rawInputs = [dto];
    }
    if (dto.seats?.length && (dto.seat !== undefined || dto.row !== undefined || dto.column !== undefined)) {
      throw new BadRequestException('Provide either top-level seat fields or the seats array, not both.');
    }

    const parsedSelections = rawInputs.map((item) => {
      const { row, column } = parseSeatInput(item);
      return {
        segmentIndex: item.segmentIndex ?? 0,
        passengerIndex: item.passengerIndex ?? 0,
        row,
        column,
      };
    });

    const { booking, context } = await this.loadOwned(userId, bookingId);
    if (booking.status !== BookingStatus.CONFIRMED && booking.status !== BookingStatus.PENDING_PAYMENT) {
      throw new ConflictException(
        `Seats can only be selected on a confirmed or pending-payment booking (this one is ${booking.status}).`,
      );
    }

    let seatState: SeatAvailability;
    if (booking.status === BookingStatus.CONFIRMED) {
      seatState = SeatAvailability.BOOKED;
    } else {
      seatState = SeatAvailability.HELD;
    }

    const seenPassengerSegment = new Set<string>();
    const bySegment = new Map<number, PassengerSeatSelection[]>();

    for (const item of parsedSelections) {
      const key = `${item.segmentIndex}:${item.passengerIndex}`;
      if (seenPassengerSegment.has(key)) {
        throw new BadRequestException(
          `Duplicate seat selection for passenger ${item.passengerIndex + 1} on segment ${item.segmentIndex}.`,
        );
      }
      seenPassengerSegment.add(key);

      if (item.segmentIndex < 0 || item.segmentIndex >= booking.segments.length) {
        throw new BadRequestException('This booking has no return flight segment.');
      }
      const passenger = booking.passengers[item.passengerIndex];
      if (!passenger) {
        throw new BadRequestException(`Passenger index ${item.passengerIndex} is out of range.`);
      }
      if (passenger.type === PassengerType.INFANT) {
        throw new BadRequestException("Infants travel on an adult's lap and cannot be assigned a seat.");
      }

      const list = bySegment.get(item.segmentIndex) ?? [];
      list.push({ passengerIndex: item.passengerIndex, row: item.row, column: item.column });
      bySegment.set(item.segmentIndex, list);
    }

    const plans: SegmentSeatPlan[] = [];

    for (const [segmentIndex, selections] of bySegment.entries()) {
      const segment = booking.segments[segmentIndex];
      const flight = context.flights.get(segment.flightId.toString());
      if (!flight) {
        throw new NotFoundException(`Flight ${segment.flightId.toString()} of this booking no longer exists.`);
      }
      if (!isOpenForBooking(flight)) {
        throw new ConflictException('This flight has already departed or is not scheduled, so seats can no longer be changed.');
      }

      const cabin = flight.cabins.find((candidate) => candidate.name === segment.cabinName);
      if (!cabin) {
        throw new BadRequestException(`This flight has no ${segment.cabinName} cabin.`);
      }

      const nextByPassenger = new Map<number, PassengerSeatSelection>(
        segment.seats.map((seat) => [
          seat.passengerIndex,
          { passengerIndex: seat.passengerIndex, row: seat.row, column: seat.column },
        ]),
      );
      for (const selection of selections) {
        const seatInCabin = cabin.seats.find((s) => s.row === selection.row && s.column === selection.column);
        if (!seatInCabin) {
          const otherCabin = flight.cabins.find(
            (c) => c.name !== segment.cabinName && c.seats.some((s) => s.row === selection.row && s.column === selection.column),
          );
          if (otherCabin) {
            throw new BadRequestException(
              `Seat ${selection.row}${selection.column} is in ${otherCabin.name}, not in your booked cabin (${segment.cabinName}).`,
            );
          }
          throw new BadRequestException(
            `Seat ${selection.row}${selection.column} does not exist in ${segment.cabinName} on this flight.`,
          );
        }
        nextByPassenger.set(selection.passengerIndex, selection);
      }

      const nextSeats = [...nextByPassenger.values()].sort((a, b) => a.passengerIndex - b.passengerIndex);
      const occupiedCoords = new Set<string>();
      for (const seat of nextSeats) {
        const coord = `${seat.row}:${seat.column}`;
        if (occupiedCoords.has(coord)) {
          throw new BadRequestException(
            `Seat ${seat.row}${seat.column} cannot be assigned to more than one passenger on the same flight.`,
          );
        }
        occupiedCoords.add(coord);
      }

      const currentCoords = new Set(segment.seats.map((seat) => `${seat.row}:${seat.column}`));
      const seatsToAcquire = nextSeats
        .filter((seat) => !currentCoords.has(`${seat.row}:${seat.column}`))
        .map(({ row, column }) => ({ row, column }));
      const seatsToRelease = segment.seats
        .filter((seat) => !occupiedCoords.has(`${seat.row}:${seat.column}`))
        .map(({ row, column }) => ({ row, column }));

      for (const { row, column } of seatsToAcquire) {
        const seatInCabin = cabin.seats.find((s) => s.row === row && s.column === column)!;
        if (seatInCabin.availability !== SeatAvailability.AVAILABLE) {
          throw new ConflictException(`Seat ${row}${column} is not available (${seatInCabin.availability}).`);
        }
      }

      plans.push({
        segmentIndex,
        flight,
        cabinName: segment.cabinName,
        nextSeats,
        seatsToAcquire,
        seatsToRelease,
      });
    }

    const acquired: HeldSegment[] = [];
    try {
      for (const plan of plans) {
        if (!plan.seatsToAcquire.length) {
          continue;
        }
        const ok = await this.tryAcquireSeats(plan.flight._id, plan.cabinName, plan.seatsToAcquire, seatState);
        if (!ok) {
          throw new ConflictException('The selected seat was taken by another booking at the same time. Please choose a different seat.');
        }
        acquired.push({ flightId: plan.flight._id, cabinName: plan.cabinName, seats: plan.seatsToAcquire });
      }
    } catch (error) {
      await this.releaseSeatsWithState(acquired, seatState);
      throw error;
    }

    const setUpdates: Record<string, unknown> = {};
    for (const plan of plans) {
      setUpdates[`segments.${plan.segmentIndex}.seats`] = plan.nextSeats;
    }

    let updatedBooking: BookingRecord | null = null;
    try {
      updatedBooking = await this.bookingModel
        .findOneAndUpdate(
          { _id: booking._id, userId: booking.userId, status: booking.status },
          { $set: setUpdates },
          { returnDocument: 'after' },
        )
        .lean<BookingRecord>()
        .exec();
    } catch (error) {
      await this.releaseSeatsWithState(acquired, seatState);
      throw error;
    }

    if (!updatedBooking) {
      await this.releaseSeatsWithState(acquired, seatState);
      throw new ConflictException('The booking status changed at the same time. Please try again.');
    }

    const released: HeldSegment[] = plans
      .filter((plan) => plan.seatsToRelease.length > 0)
      .map((plan) => ({ flightId: plan.flight._id, cabinName: plan.cabinName, seats: plan.seatsToRelease }));
    await this.releaseSeatsWithState(released, seatState);

    return this.toResponse(updatedBooking, context);
  }

  private async tryAcquireSeats(
    flightId: Types.ObjectId,
    cabinName: CabinType,
    seats: SeatCoordinate[],
    targetState: SeatAvailability,
  ): Promise<boolean> {
    const updated = await this.flightModel
      .findOneAndUpdate(
        {
          _id: flightId,
          status: FlightStatus.SCHEDULED,
          'departure.timestamp': { $gt: new Date() },
          $and: seats.map(({ row, column }) => ({
            cabins: {
              $elemMatch: {
                name: cabinName,
                seats: { $elemMatch: { row, column, availability: SeatAvailability.AVAILABLE } },
              },
            },
          })),
        },
        { $set: { 'cabins.$[cabin].seats.$[seat].availability': targetState } },
        { arrayFilters: seatArrayFilters(cabinName, seats, SeatAvailability.AVAILABLE), projection: { _id: 1 } },
      )
      .lean()
      .exec();
    return updated !== null;
  }

  private async releaseSeatsWithState(segments: HeldSegment[], fromState: SeatAvailability): Promise<void> {
    for (const { flightId, cabinName, seats } of segments) {
      if (!seats.length) {
        continue;
      }
      await this.flightModel
        .updateOne(
          { _id: flightId },
          { $set: { 'cabins.$[cabin].seats.$[seat].availability': SeatAvailability.AVAILABLE } },
          { arrayFilters: seatArrayFilters(cabinName, seats, fromState) },
        )
        .exec();
    }
  }

  async eTicket(userId: string, bookingId: string): Promise<ETicketDocument> {
    const { booking, context } = await this.loadOwned(userId, bookingId);
    if (booking.status !== BookingStatus.CONFIRMED && booking.status !== BookingStatus.COMPLETED) {
      throw new ConflictException(`The e-ticket is available once the booking is confirmed (this one is ${booking.status}).`);
    }
    const summary = this.toResponse(booking, context);
    const money = (cents: number) => `USD ${(cents / 100).toFixed(2)}`;
    const lines: PdfLine[] = [
      { text: 'E-TICKET', size: 22, bold: true },
      { text: `Booking reference: ${summary.reference ?? ''}`, size: 14, bold: true, gapBefore: 8 },
      { text: `Status: ${summary.status}` },
      { text: `Issued: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC` },
      { text: 'Flights', size: 14, bold: true, gapBefore: 14 },
    ];
    summary.segments.forEach((segment, index) => {
      let legLabel: string;
      if (index === 0) {
        legLabel = 'Outbound';
      } else {
        legLabel = 'Return';
      }
      lines.push(
        { text: `${legLabel}: ${segment.flightNumber}  ${segment.airlineName}`, bold: true, gapBefore: 6 },
        { text: `From ${segment.departure.iataCode}  ${segment.departure.localTime.replace('T', ' ')} (${segment.departure.timeZone})` },
        { text: `To   ${segment.arrival.iataCode}  ${segment.arrival.localTime.replace('T', ' ')} (${segment.arrival.timeZone})` },
        { text: `Cabin: ${segment.cabinName}` },
      );
    });
    lines.push({ text: 'Passengers', size: 14, bold: true, gapBefore: 14 });
    summary.passengers.forEach((passenger, index) => {
      const seats = passenger.seats
        .map((seat) => {
          let segmentLabel: string;
          if (seat.segment === 0) {
            segmentLabel = 'outbound';
          } else {
            segmentLabel = 'return';
          }
          return `${segmentLabel} ${seat.seat}`;
        })
        .join(', ');
      let extraBagsText: string;
      if (passenger.extraBagWeights.length) {
        extraBagsText = passenger.extraBagWeights.map((kg) => `${kg} kg`).join(', ');
      } else {
        extraBagsText = 'none';
      }
      lines.push(
        { text: `${index + 1}. ${passenger.fullName} (${passenger.type})`, bold: true, gapBefore: 6 },
        { text: `Passport/ID: ${passenger.passportNumber}    Seats: ${seats || 'none (on an adult\'s lap)'}` },
        { text: `Extra bags: ${extraBagsText}` },
      );
    });
    lines.push(
      { text: 'Payment', size: 14, bold: true, gapBefore: 14 },
      { text: `Fares: ${money(summary.fareTotal)}    Extra baggage: ${money(summary.baggageFee)}` },
      { text: `Total paid: ${money(summary.total)}`, bold: true },
      { text: 'Times are local to each airport.', size: 9, gapBefore: 20 },
    );
    return { fileName: `e-ticket-${summary.reference ?? summary.id}.pdf`, pdf: buildTextPdf(lines) };
  }

  private async loadOwned(userId: string, bookingId: string): Promise<OwnedBookingContext> {
    if (!isValidObjectId(bookingId)) {
      throw new NotFoundException(BOOKING_NOT_FOUND);
    }
    const userObjectId = new Types.ObjectId(userId);
    await this.expireOverdueHolds({ userId: userObjectId });
    const booking = await this.bookingModel.findOne({ _id: bookingId, userId: userObjectId }).lean<BookingRecord>().exec();
    if (!booking) {
      throw new NotFoundException(BOOKING_NOT_FOUND);
    }
    const context = await this.loadContext(booking.segments.map((segment) => segment.flightId));
    return { booking, context };
  }

  private quote(booking: BookingRecord, context: BookingContext): CancellationQuoteDto {
    const outbound = context.flights.get(booking.segments[0].flightId.toString());
    let airline: AirlineRecord | undefined;
    if (outbound) {
      airline = context.airlines.get(outbound.airlineId.toString());
    }
    let totalPaid = 0;
    if (booking.payment?.status === PaymentIntentStatus.SUCCEEDED) {
      totalPaid = booking.cost;
    }
    const base = { bookingId: booking._id.toString(), totalPaid, daysBeforeDeparture: 0, refundPercentage: 0, refundAmount: 0 };

    if (booking.status !== BookingStatus.CONFIRMED) {
      return { ...base, cancellable: false, reason: `Only confirmed bookings can be cancelled (this one is ${booking.status}).` };
    }
    if (!outbound) {
      return { ...base, cancellable: false, reason: 'The flight of this booking no longer exists.' };
    }
    if (outbound.departure.timestamp <= new Date()) {
      return { ...base, cancellable: false, reason: 'The flight has already departed, so the booking can no longer be cancelled.' };
    }
    const daysLeft = daysBeforeService(outbound.departure.timestamp);
    const percentage = refundPercentage(airline?.cancellationPolicies ?? [], daysLeft);
    return {
      ...base,
      daysBeforeDeparture: daysLeft,
      refundPercentage: percentage,
      refundAmount: refundAmount(totalPaid, percentage),
      cancellable: true,
      reason: null,
    };
  }

  private async cancelPaymentIntent(paymentIntentId: string): Promise<void> {
    try {
      await this.stripeService.stripe.paymentIntents.cancel(paymentIntentId);
    } catch (error) {
      let message: string;
      if (error instanceof Error) {
        message = error.message;
      } else {
        message = String(error);
      }
      this.logger.warn(`Could not cancel PaymentIntent ${paymentIntentId}: ${message}`);
    }
  }

  private async holdRequestedSeats(
    flight: FlightRecord,
    cabin: FlightRecord['cabins'][number],
    requestedSeats: string[],
    seatedCount: number,
    label: string,
  ): Promise<SeatCoordinate[]> {
    if (requestedSeats.length !== seatedCount) {
      throw new BadRequestException(`Select ${seatedCount} seat(s) for ${label}.`);
    }
    const coords = requestedSeats.map((code) => parseSeatInput({ seat: code.trim().toUpperCase() }));
    const keys = coords.map(({ row, column }) => `${row}${column}`);
    if (new Set(keys).size !== keys.length) {
      throw new BadRequestException(`Each passenger on ${label} must have a different seat.`);
    }
    for (const { row, column } of coords) {
      const exists = cabin.seats.some((seat) => seat.row === row && seat.column === column);
      if (!exists) {
        throw new BadRequestException(`Seat ${row}${column} does not exist in ${cabin.name} on ${label}.`);
      }
    }
    if (!(await this.tryHoldSeats(flight._id, cabin.name, coords))) {
      throw new ConflictException(`One or more selected seats on ${label} are no longer available. Choose different seats.`);
    }
    return coords;
  }

  private async holdSeats(flight: FlightRecord, cabinName: CabinType, count: number, label: string): Promise<SeatCoordinate[]> {
    let current = flight;
    for (let attempt = 0; attempt <= MAX_HOLD_RETRIES; attempt += 1) {
      const cabin = current.cabins.find((candidate) => candidate.name === cabinName);
      let seats: SeatCoordinate[] | null = null;
      if (cabin) {
        let randomFn: ((max: number) => number) | undefined;
        if (attempt !== 0) {
          randomFn = this.random;
        }
        seats = pickSeats(cabin.seats, count, randomFn);
      }
      if (!seats) {
        const left = cabin?.seats.filter((seat) => seat.availability === SeatAvailability.AVAILABLE).length ?? 0;
        throw new ConflictException(`Not enough seats left in ${cabinName} on ${label}: ${count} needed, ${left} available.`);
      }
      if (await this.tryHoldSeats(current._id, cabinName, seats)) {
        return seats;
      }

      const reread = await this.flightModel.findById(current._id).lean<FlightRecord>().exec();
      if (!reread || !isOpenForBooking(reread)) {
        throw new ConflictException(`${capitalize(label)} is no longer open for booking.`);
      }
      current = reread;
    }
    throw new ConflictException(`The seats on ${label} were taken by other bookings at the same time. Please try again.`);
  }

  private async tryHoldSeats(flightId: Types.ObjectId, cabinName: CabinType, seats: SeatCoordinate[]): Promise<boolean> {
    const updated = await this.flightModel
      .findOneAndUpdate(
        {
          _id: flightId,
          status: FlightStatus.SCHEDULED,
          'departure.timestamp': { $gt: new Date() },
          $and: seats.map(({ row, column }) => ({
            cabins: { $elemMatch: { name: cabinName, seats: { $elemMatch: { row, column, availability: SeatAvailability.AVAILABLE } } } },
          })),
        },
        { $set: { 'cabins.$[cabin].seats.$[seat].availability': SeatAvailability.HELD } },
        { arrayFilters: seatArrayFilters(cabinName, seats, SeatAvailability.AVAILABLE), projection: { _id: 1 } },
      )
      .lean()
      .exec();
    return updated !== null;
  }

  private async releaseHeld(segments: HeldSegment[]): Promise<void> {
    for (const { flightId, cabinName, seats } of segments) {
      if (!seats.length) {
        continue;
      }
      await this.flightModel
        .updateOne(
          { _id: flightId },
          { $set: { 'cabins.$[cabin].seats.$[seat].availability': SeatAvailability.AVAILABLE } },
          { arrayFilters: seatArrayFilters(cabinName, seats, SeatAvailability.HELD) },
        )
        .exec();
    }
  }

  private async saveWithUniqueReference(data: Omit<FlightBooking, 'reference' | 'payment' | 'policiesAcceptedAt' | 'description' | 'rating' | 'pendingChange' | 'extraPayments'>): Promise<BookingRecord> {
    for (let attempt = 1; attempt <= REFERENCE_ATTEMPTS; attempt += 1) {
      try {
        const created = await this.bookingModel.create({ ...data, reference: generateReference() });
        return created.toObject() as BookingRecord;
      } catch (error) {
        if (!isDuplicateReferenceError(error)) {
          throw error;
        }
      }
    }
    throw new InternalServerErrorException('Could not generate a unique booking reference. Please try again.');
  }

  private async loadContext(flightIds: Types.ObjectId[]): Promise<BookingContext> {
    const flights = await this.flightModel.find({ _id: { $in: flightIds } }).lean<FlightRecord[]>().exec();
    const airlines = await this.airlineModel
      .find({ _id: { $in: flights.map((flight) => flight.airlineId) } })
      .select('name iataCode status bagPolicy cancellationPolicies')
      .lean<AirlineRecord[]>()
      .exec();
    const airports = await this.airportModel
      .find({ _id: { $in: flights.flatMap((flight) => [flight.departure.airportId, flight.arrival.airportId]) } })
      .select('iataCode cityId')
      .lean<AirportRecord[]>()
      .exec();
    const cities = await this.cityModel
      .find({ _id: { $in: airports.map((airport) => airport.cityId) } })
      .select('timeZone')
      .lean<CityRecord[]>()
      .exec();
    const zoneOfCity = new Map(cities.map((city) => [city._id.toString(), city.timeZone]));

    return {
      flights: new Map(flights.map((flight) => [flight._id.toString(), flight])),
      airlines: new Map(airlines.map((airline) => [airline._id.toString(), airline])),
      airports: new Map(
        airports.map((airport) => [
          airport._id.toString(),
          { iataCode: airport.iataCode, timeZone: zoneOfCity.get(airport.cityId?.toString()) ?? 'UTC' },
        ]),
      ),
    };
  }

  private airportOf(context: BookingContext, airportId: Types.ObjectId): AirportContext {
    return context.airports.get(airportId.toString()) ?? { iataCode: '???', timeZone: 'UTC' };
  }

  private displayStatus(booking: BookingRecord, context: BookingContext): BookingStatus {
    if (booking.status !== BookingStatus.CONFIRMED || !booking.segments.length) {
      return booking.status;
    }
    const now = new Date();
    let latestArrival: Date | null = null;
    for (const segment of booking.segments) {
      const flight = context.flights.get(segment.flightId.toString());
      if (!flight) {
        return booking.status;
      }
      if (!latestArrival || flight.arrival.timestamp > latestArrival) {
        latestArrival = flight.arrival.timestamp;
      }
    }
    if (latestArrival && latestArrival <= now) {
      return BookingStatus.COMPLETED;
    }
    return booking.status;
  }

  private toResponse(
    booking: BookingRecord,
    context: BookingContext,
    refunds?: RefundResponseDto[],
  ): FlightBookingResponseDto {
    const infants = booking.passengers.filter((passenger) => passenger.type === PassengerType.INFANT).length;
    const stop = (stop: FlightStopPoint): BookingAirportDto => {
      const airport = this.airportOf(context, stop.airportId);
      return {
        airportId: stop.airportId.toString(),
        iataCode: airport.iataCode,
        timestamp: stop.timestamp.toISOString(),
        localTime: utcToLocal(stop.timestamp, airport.timeZone),
        timeZone: airport.timeZone,
      };
    };

    const status = this.displayStatus(booking, context);
    let reference: string | null = null;
    if (isReferenceVisible(status)) {
      reference = booking.reference;
    }
    let holdExpiresAt: string | null = null;
    if (booking.holdExpiresAt) {
      holdExpiresAt = booking.holdExpiresAt.toISOString();
    }
    let pendingChange: FlightBookingResponseDto['pendingChange'] = null;
    if (booking.pendingChange) {
      pendingChange = {
        segmentIndex: booking.pendingChange.segmentIndex,
        flightId: booking.pendingChange.segment.flightId.toString(),
        amountDue: booking.pendingChange.amountDue,
        paymentIntentId: booking.pendingChange.paymentIntentId,
        paymentStatus: booking.pendingChange.paymentStatus,
        holdExpiresAt: booking.pendingChange.holdExpiresAt.toISOString(),
      };
    }

    const response: FlightBookingResponseDto = {
      id: booking._id.toString(),
      reference,
      status,
      segments: booking.segments.map((segment) => {
        const flight = context.flights.get(segment.flightId.toString());
        if (!flight) {
          throw new NotFoundException(`Flight ${segment.flightId.toString()} of this booking no longer exists.`);
        }
        const airline = context.airlines.get(flight.airlineId.toString());
        return {
          flightId: flight._id.toString(),
          flightNumber: `${airline?.iataCode ?? '??'} ${flight.number}`,
          airlineName: airline?.name ?? '',
          departure: stop(flight.departure),
          arrival: stop(flight.arrival),
          cabinName: segment.cabinName,
          seatPrice: segment.seatPrice,
          infantPrice: infantFare(segment.seatPrice),
          seatedPassengers: segment.seats.length,
          infants,
          fare: segmentFare(segment.seatPrice, segment.seats.length, infants),
        };
      }),
      passengers: booking.passengers.map((passenger, index) => ({
        fullName: passenger.fullName,
        dateOfBirth: passenger.dateOfBirth.toISOString().slice(0, 10),
        type: passenger.type,
        passportNumber: passenger.passportNumber,
        extraBagWeights: passenger.extraBagWeights,
        seats: booking.segments.flatMap((segment, segmentIndex) =>
          segment.seats
            .filter((seat) => seat.passengerIndex === index)
            .map((seat) => ({ segment: segmentIndex, seat: `${seat.row}${seat.column}` })),
        ),
      })),
      fareTotal: booking.fareTotal,
      baggageFee: booking.baggageFee,
      total: booking.fareTotal + booking.baggageFee,
      holdExpiresAt,
      pendingChange,
    };
    if (refunds) {
      response.refunds = refunds;
    }
    return response;
  }
}

function paymentSources(booking: Pick<BookingRecord, 'payment' | 'extraPayments'>): RefundSource[] {
  const first: RefundSource[] = [];
  if (booking.payment?.status === PaymentIntentStatus.SUCCEEDED) {
    first.push({ paymentIntentId: booking.payment.paymentIntentId, amount: booking.payment.amount });
  }
  return [...first, ...(booking.extraPayments ?? []).map(({ paymentIntentId, amount }) => ({ paymentIntentId, amount }))];
}

function assertSameRoute(current: FlightRecord, next: FlightRecord): void {
  if (!next.departure.airportId.equals(current.departure.airportId) || !next.arrival.airportId.equals(current.arrival.airportId)) {
    throw new BadRequestException('The new flight must fly the same route (same departure and arrival airports).');
  }
}

function assertReturnTrip(outbound: FlightRecord, inbound: FlightRecord): void {
  const reversed =
    inbound.departure.airportId.equals(outbound.arrival.airportId) &&
    inbound.arrival.airportId.equals(outbound.departure.airportId);
  if (!reversed) {
    throw new BadRequestException('The return flight must fly the reverse route of the outbound flight.');
  }
  if (inbound.departure.timestamp <= outbound.arrival.timestamp) {
    throw new BadRequestException('The return flight must depart after the outbound flight arrives.');
  }
}

function seatArrayFilters(cabinName: CabinType, seats: SeatCoordinate[], availability: SeatAvailability) {
  return [
    { 'cabin.name': cabinName },
    { $or: seats.map(({ row, column }) => ({ 'seat.row': row, 'seat.column': column, 'seat.availability': availability })) },
  ];
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function parseSeatInput(item: SeatAssignmentInputDto): SeatCoordinate {
  if (item.seat !== undefined) {
    const match = /^([1-9]\d*)([A-Z])$/.exec(item.seat.trim().toUpperCase());
    if (!match) {
      throw new BadRequestException('seat must be a row number followed by a seat letter (e.g. "12A").');
    }
    const row = Number(match[1]);
    const column = match[2];
    if ((item.row !== undefined && item.row !== row) || (item.column !== undefined && item.column !== column)) {
      throw new BadRequestException('seat does not match row and column.');
    }
    return { row, column };
  }
  if (item.row !== undefined && item.column !== undefined) {
    return { row: item.row, column: item.column.trim().toUpperCase() };
  }
  throw new BadRequestException('Provide a seat (e.g. "12A") or both row and column.');
}
