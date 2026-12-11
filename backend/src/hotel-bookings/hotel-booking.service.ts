import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { DateTime } from 'luxon';
import { type Connection, type Model, Types } from 'mongoose';
import { City } from '../database/schemas/city.schema.js';
import { BookingStatus, HotelBooking, PaymentIntentStatus } from '../database/schemas/expense.schema.js';
import { Hotel, ProviderStatus, Room, RoomStatus, RoomType } from '../database/schemas/provider.schema.js';
import { StripeService } from '../payments/stripe.service.js';
import { CreateHotelBookingDto } from './dto/create-hotel-booking.dto.js';
import { HotelBookingResponseDto } from './dto/hotel-booking-response.dto.js';
import { ADULT_AGE, HOTEL_HOLD_MINUTES, HOTEL_HOLD_SWEEP_BATCH_SIZE } from './hotel-booking.constants.js';
import {
  assertGuests,
  assertOccupancy,
  guestAges,
  parseStay,
  rangesOverlap,
  bookingRange,
  stayTotal,
} from './hotel-booking-rules.js';

interface HotelRecord extends Pick<Hotel, 'name' | 'status' | 'cityId'> {
  _id: Types.ObjectId;
}
interface RoomRecord extends Room {
  _id: Types.ObjectId;
}
interface HotelBookingRecord extends HotelBooking {
  _id: Types.ObjectId;
}
interface CityTimeZoneRecord {
  timeZone?: string;
}
interface IdOnlyRecord {
  _id: Types.ObjectId;
}
interface RoomTypeNameRecord {
  _id: Types.ObjectId;
  name: string;
}
export interface ExpireOverdueHoldsScope {
  roomIds?: Types.ObjectId[];
  userId?: Types.ObjectId;
}

const HOTEL_NOT_FOUND = 'Hotel not found.';
const MAX_NAME_LENGTH = 100;

@Injectable()
export class HotelBookingService {
  private readonly logger = new Logger(HotelBookingService.name);

  constructor(
    @InjectModel(HotelBooking.name) private readonly hotelBookingModel: Model<HotelBooking>,
    @InjectModel(Hotel.name) private readonly hotelModel: Model<Hotel>,
    @InjectModel(Room.name) private readonly roomModel: Model<Room>,
    @InjectModel(RoomType.name) private readonly roomTypeModel: Model<RoomType>,
    @InjectModel(City.name) private readonly cityModel: Model<City>,
    @InjectConnection() private readonly connection: Connection,
    private readonly stripeService: StripeService,
  ) {}

  async create(userId: string, dto: CreateHotelBookingDto): Promise<HotelBookingResponseDto> {
    assertGuests(dto.rooms);

    const hotel = await this.hotelModel.findById(dto.hotelId).select('name status cityId').lean<HotelRecord>().exec();
    if (!hotel || hotel.status !== ProviderStatus.ACTIVE) {
      throw new NotFoundException(HOTEL_NOT_FOUND);
    }
    const city = await this.cityModel.findById(hotel.cityId).select('timeZone').lean<CityTimeZoneRecord>().exec();
    const today = DateTime.now().setZone(city?.timeZone ?? 'UTC').toISODate() ?? DateTime.utc().toISODate()!;
    const stay = parseStay(dto.checkIn, dto.checkOut, today);

    const roomIds = dto.rooms.map((room) => new Types.ObjectId(room.roomId));
    const rooms = await this.roomModel.find({ _id: { $in: roomIds }, hotelId: hotel._id }).lean<RoomRecord[]>().exec();
    const roomById = new Map(rooms.map((room) => [room._id.toString(), room]));
    for (const guests of dto.rooms) {
      const room = roomById.get(guests.roomId);
      if (!room) {
        throw new NotFoundException(`Room ${guests.roomId} not found in this hotel.`);
      }
      if (room.status !== RoomStatus.ACTIVE) {
        throw new ConflictException(`Room ${room.number} is not available for booking.`);
      }
      assertOccupancy(guests, room);
    }

    await this.expireOverdueHolds({ roomIds });

    const prices = dto.rooms.map((guests) => roomById.get(guests.roomId)!.pricePerNight);
    const total = stayTotal(prices, stay.nights);
    let nightSuffix = 's';
    if (stay.nights === 1) {
      nightSuffix = '';
    }
    const name = `${hotel.name}, ${stay.nights} night${nightSuffix}`.slice(0, MAX_NAME_LENGTH);

    const booking = await this.connection.transaction(async (session) => {
      const now = new Date();
      await this.roomModel.updateMany({ _id: { $in: roomIds } }, { $set: { updatedAt: now } }, { session, timestamps: false }).exec();

      const current = await this.roomModel.find({ _id: { $in: roomIds } }).session(session).lean<RoomRecord[]>().exec();
      for (const room of current) {
        if (room.status !== RoomStatus.ACTIVE) {
          throw new ConflictException(`Room ${room.number} is not available for booking.`);
        }
        if ((room.blockedDates ?? []).some((range) => rangesOverlap(range, stay))) {
          throw new ConflictException(`Room ${room.number} is blocked by the hotel for some of these dates. Nothing was held.`);
        }
      }

      const candidates = await this.hotelBookingModel
        .find({
          'rooms.roomId': { $in: roomIds },
          startDate: { $lt: stay.endDate },
          $or: [
            { status: BookingStatus.CONFIRMED },
            { status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: { $gt: now } },
            { status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: null },
          ],
        })
        .select('startDate nightsCount rooms')
        .session(session)
        .lean<Pick<HotelBookingRecord, '_id' | 'startDate' | 'nightsCount' | 'rooms'>[]>()
        .exec();
      const taken = new Set(
        candidates
          .filter((booking) => rangesOverlap(bookingRange(booking), stay))
          .flatMap((booking) => booking.rooms.map((room) => room.roomId.toString())),
      );
      const clashing = current.filter((room) => taken.has(room._id.toString())).map((room) => room.number);
      if (clashing.length) {
        let roomSuffix = 's';
        if (clashing.length === 1) {
          roomSuffix = '';
        }
        throw new ConflictException(`Room${roomSuffix} ${clashing.join(', ')} already booked for these dates. Nothing was held.`);
      }

      const [created] = await this.hotelBookingModel.create(
        [
          {
            userId: new Types.ObjectId(userId),
            expenseType: 'hotel_booking',
            name,
            cost: total,
            status: BookingStatus.PENDING_PAYMENT,
            startDate: stay.startDate,
            nightsCount: stay.nights,
            holdExpiresAt: new Date(Date.now() + HOTEL_HOLD_MINUTES * 60_000),
            rooms: dto.rooms.map((guests, index) => ({
              roomId: roomIds[index],
              pricePerNight: prices[index],
              guestAges: guestAges(guests),
            })),
          },
        ],
        { session },
      );
      return created.toObject() as HotelBookingRecord;
    });

    return this.toResponse(booking, hotel, roomById);
  }

  async expireOverdueHolds(scope: ExpireOverdueHoldsScope = {}): Promise<number> {
    const overdue = { status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: { $lte: new Date() } };
    const filter: Record<string, unknown> = { ...overdue };
    if (scope.roomIds) {
      filter['rooms.roomId'] = { $in: scope.roomIds };
    }
    if (scope.userId) {
      filter.userId = scope.userId;
    }
    const candidates = await this.hotelBookingModel
      .find(filter)
      .select('_id')
      .limit(HOTEL_HOLD_SWEEP_BATCH_SIZE)
      .lean<IdOnlyRecord[]>()
      .exec();

    let expired = 0;
    for (const { _id } of candidates) {
      const booking = await this.hotelBookingModel
        .findOneAndUpdate({ _id, ...overdue }, { $set: { status: BookingStatus.EXPIRED } }, { returnDocument: 'after' })
        .select('payment')
        .lean<Pick<HotelBookingRecord, '_id' | 'payment'>>()
        .exec();
      if (!booking) {
        continue;
      }
      if (booking.payment && booking.payment.status !== PaymentIntentStatus.SUCCEEDED) {
        await this.cancelPaymentIntent(booking.payment.paymentIntentId);
      }
      expired += 1;
    }
    return expired;
  }

  private async cancelPaymentIntent(paymentIntentId: string): Promise<void> {
    try {
      await this.stripeService.stripe.paymentIntents.cancel(paymentIntentId);
    } catch (error) {
      let errorMessage: string;
      if (error instanceof Error) {
        errorMessage = error.message;
      } else {
        errorMessage = String(error);
      }
      this.logger.warn(`Could not cancel PaymentIntent ${paymentIntentId}: ${errorMessage}`);
    }
  }

  private async toResponse(booking: HotelBookingRecord, hotel: HotelRecord, roomById: Map<string, RoomRecord>): Promise<HotelBookingResponseDto> {
    const typeIds = [...new Set([...roomById.values()].map((room) => room.roomTypeId.toString()))];
    const types = await this.roomTypeModel.find({ _id: { $in: typeIds } }).select('name').lean<RoomTypeNameRecord[]>().exec();
    const typeName = new Map(types.map((type) => [type._id.toString(), type.name]));
    const { startDate, endDate } = bookingRange(booking);

    const rooms = booking.rooms.map((booked) => {
      const room = roomById.get(booked.roomId.toString());
      const adults = booked.guestAges.filter((age) => age >= ADULT_AGE).length;
      let roomType: string | null = null;
      if (room) {
        roomType = typeName.get(room.roomTypeId.toString()) ?? null;
      }
      return {
        roomId: booked.roomId.toString(),
        number: room?.number ?? 0,
        type: roomType,
        pricePerNight: booked.pricePerNight,
        adults,
        childAges: booked.guestAges.filter((age) => age < ADULT_AGE),
        price: booked.pricePerNight * booking.nightsCount,
      };
    });
    let holdExpiresAt: string | null = null;
    if (booking.holdExpiresAt) {
      holdExpiresAt = booking.holdExpiresAt.toISOString();
    }
    return {
      id: booking._id.toString(),
      status: booking.status,
      hotel: { id: hotel._id.toString(), name: hotel.name },
      checkIn: startDate.toISOString().slice(0, 10),
      checkOut: endDate.toISOString().slice(0, 10),
      nights: booking.nightsCount,
      rooms,
      adults: rooms.reduce((sum, room) => sum + room.adults, 0),
      children: rooms.reduce((sum, room) => sum + room.childAges.length, 0),
      total: booking.cost,
      holdExpiresAt,
    };
  }
}
