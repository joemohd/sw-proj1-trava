import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, isValidObjectId, Model, Types } from 'mongoose';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { NotificationType } from '../database/schemas/notification.schema.js';
import { UserRole } from '../database/schemas/user.schema.js';
import {
  BookingStatus,
  HotelBooking,
} from '../database/schemas/expense.schema.js';
import { Hotel, Room, RoomType } from '../database/schemas/provider.schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { RefundResponseDto } from '../payments/dto/payment.dto.js';
import { RefundsService, toRefundResponse } from '../payments/refunds.service.js';
import { ADULT_AGE } from './hotel-booking.constants.js';
import type { CreateReviewDto } from './dto/create-review.dto.js';
import type { UpdateReviewDto } from './dto/update-review.dto.js';
import type { ReplyReviewDto } from './dto/reply-review.dto.js';
import type {
  CancelHotelBookingResponseDto,
  HotelReservationDetailDto,
  HotelReservationGroupsResponseDto,
  HotelReservationSummaryDto,
  ReviewResponseDto,
} from './dto/hotel-booking-response.dto.js';

interface WithObjectId {
  _id: Types.ObjectId;
}
type BookingDoc = HydratedDocument<HotelBooking> & WithObjectId;
type Group = 'pendingPayment' | 'upcoming' | 'past' | 'cancelled';
interface HotelRecord extends Hotel {
  _id: Types.ObjectId;
}
interface RoomInfo {
  number: number | null;
  type: string | null;
}
interface BookingContext {
  hotelsByRoom: Map<string, HotelRecord>;
  roomInfo: Map<string, RoomInfo>;
}
interface MaybeObjectId {
  _id?: Types.ObjectId;
}
interface RoomHotelIdRecord {
  hotelId: Types.ObjectId;
}
interface RoomContextRecord {
  _id: Types.ObjectId;
  hotelId: Types.ObjectId;
  number?: number;
  roomTypeId?: Types.ObjectId;
}
interface RoomTypeNameRecord {
  _id: Types.ObjectId;
  name: string;
}
interface ReviewRating {
  rating: number;
}
interface BookingReviewRatingRecord {
  review: ReviewRating | null;
}
interface HotelSummaryInfo {
  id: string;
  name: string;
}
interface ReviewReplyInfo {
  text: string;
  moderatorId: string;
  repliedAt: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class HotelBookingsService {
  private readonly logger = new Logger(HotelBookingsService.name);

  constructor(
    @InjectModel(HotelBooking.name) private readonly bookingModel: Model<HotelBooking>,
    @InjectModel(Hotel.name) private readonly hotelModel: Model<Hotel>,
    @InjectModel(Room.name) private readonly roomModel: Model<Room>,
    @InjectModel(RoomType.name) private readonly roomTypeModel: Model<RoomType>,
    @Optional() private readonly refundsService?: RefundsService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) { }

  async listMine(user: AuthenticatedUser): Promise<HotelReservationGroupsResponseDto> {
    const bookings = await this.bookingModel
      .find({ userId: new Types.ObjectId(user.id) })
      .sort({ startDate: -1 })
      .exec();

    const context = await this.bookingContext(bookings);
    const groups: Record<Group, HotelReservationSummaryDto[]> = { pendingPayment: [], upcoming: [], past: [], cancelled: [] };
    const now = Date.now();
    for (const booking of bookings) {
      if (booking.status === BookingStatus.PENDING_PAYMENT) {
        if (booking.holdExpiresAt && booking.holdExpiresAt.getTime() > now) {
          groups.pendingPayment.push(this.toSummary(booking, context));
        }
        continue;
      }
      groups[this.groupOf(booking)].push(this.toSummary(booking, context));
    }
    return groups;
  }

  async getMine(bookingId: string, user: AuthenticatedUser): Promise<HotelReservationDetailDto> {
    const booking = await this.getOwnedBookingOrThrow(bookingId, user.id);
    const context = await this.bookingContext([booking]);
    const refund = await this.refundsService?.findForBooking(booking._id);
    let refundDto: RefundResponseDto | null = null;
    if (refund) {
      refundDto = toRefundResponse(refund);
    }
    return this.toDetail(booking, context, refundDto);
  }

  async cancel(bookingId: string, user: AuthenticatedUser): Promise<CancelHotelBookingResponseDto> {
    const booking = await this.getOwnedBookingOrThrow(bookingId, user.id);
    if (booking.status !== BookingStatus.CONFIRMED) {
      throw new BadRequestException('Only a Confirmed reservation can be cancelled.');
    }
    if (this.toUtcMidnight(booking.startDate) <= this.todayUtcMidnight()) {
      throw new BadRequestException('A reservation can only be cancelled before its check-in date.');
    }

    const hotel = await this.hotelForBooking(booking);
    const daysBefore = Math.floor(
      (this.toUtcMidnight(booking.startDate).getTime() - this.todayUtcMidnight().getTime()) / DAY_MS,
    );
    const refundPercent = this.refundPercentFor(hotel, daysBefore);
    const refundAmount = Math.round(((booking.cost ?? 0) * refundPercent) / 100);

    booking.status = BookingStatus.CANCELLED;
    await booking.save();

    let refundDetails: RefundResponseDto | null = null;
    let refundError: string | null = null;
    if (refundAmount > 0 && booking.payment?.paymentIntentId && this.refundsService) {
      try {
        const saved = await this.refundsService.issue({
          bookingId: booking._id,
          bookingType: 'hotel',
          userId: booking.userId,
          paymentIntentId: booking.payment.paymentIntentId,
          amount: refundAmount,
        });
        if (saved) {
          refundDetails = toRefundResponse(saved);
        } else {
          refundDetails = null;
        }
      } catch (error) {
        if (error instanceof Error) {
          refundError = error.message;
        } else {
          refundError = String(error);
        }
        this.logger.error(`Refund for cancelled hotel booking ${booking._id.toString()} failed: ${refundError}`);
      }
    }

    if (this.notificationsService) {
      const hotelName = hotel?.name ?? 'your hotel';
      let refundNote: string;
      if (refundAmount > 0) {
        refundNote = ` A ${refundPercent}% refund (${refundAmount} cents) has been initiated.`;
      } else {
        refundNote = ' Per the hotel cancellation policy, no refund applies.';
      }
      let notificationType: NotificationType;
      if (refundAmount > 0) {
        notificationType = NotificationType.REFUND_ISSUED;
      } else {
        notificationType = NotificationType.BOOKING_CANCELLED;
      }
      try {
        await this.notificationsService.create({
          userId: booking.userId,
          type: notificationType,
          title: `Hotel reservation at ${hotelName} cancelled`,
          message: `Your hotel reservation ${booking._id.toString()} at ${hotelName} has been cancelled.${refundNote}`,
          metadata: {
            bookingId: booking._id.toString(),
            bookingType: 'hotel',
            hotelId: hotel?._id?.toString() ?? null,
            refundPercentage: refundPercent,
            refundAmount,
            refundId: refundDetails?.id ?? null,
          },
        });
      } catch (error) {
        let errorMessage: string;
        if (error instanceof Error) {
          errorMessage = error.message;
        } else {
          errorMessage = String(error);
        }
        this.logger.warn(
          `Failed to send cancellation notification for hotel booking ${booking._id.toString()}: ${errorMessage}`,
        );
      }
    }

    let status: string;
    if (refundDetails) {
      status = refundDetails.status;
    } else if (refundError) {
      status = 'Failed';
    } else if (refundAmount > 0) {
      status = 'Pending';
    } else {
      status = 'none';
    }

    return {
      id: booking._id.toString(),
      status: booking.status,
      refund: {
        id: refundDetails?.id ?? null,
        percent: refundPercent,
        amount: refundAmount,
        currency: refundDetails?.currency ?? 'usd',
        status,
        details: refundDetails,
        error: refundError,
      },
    };
  }

  async submitReview(bookingId: string, user: AuthenticatedUser, dto: CreateReviewDto) {
    const booking = await this.getOwnedBookingOrThrow(bookingId, user.id);
    if (!this.isCompleted(booking)) {
      throw new BadRequestException('You can only review a reservation after its check-out date has passed.');
    }
    if (booking.review) {
      throw new ConflictException('This reservation has already been reviewed.');
    }
    if (booking.status === BookingStatus.CONFIRMED) {
      booking.status = BookingStatus.COMPLETED;
    }

    booking.review = { rating: dto.rating, comment: dto.comment ?? '', reply: null } as HotelBooking['review'];
    booking.rating = dto.rating;
    await booking.save();

    await this.recalcHotelAverage(booking);
    return this.reviewResponse(booking);
  }

  async updateReview(reviewId: string, user: AuthenticatedUser, dto: UpdateReviewDto) {
    if (dto.rating === undefined && dto.comment === undefined) {
      throw new BadRequestException('Provide at least one of "rating" or "comment".');
    }
    const booking = await this.getBookingByReviewOrThrow(reviewId);
    if (booking.userId.toString() !== user.id) {
      throw new ForbiddenException('You can only edit your own review.');
    }
    if (dto.rating !== undefined) {
      booking.review!.rating = dto.rating;
      booking.rating = dto.rating;
    }
    if (dto.comment !== undefined) {
      booking.review!.comment = dto.comment;
    }
    await booking.save();

    await this.recalcHotelAverage(booking);
    return this.reviewResponse(booking);
  }

  async deleteReview(reviewId: string, user: AuthenticatedUser) {
    const booking = await this.getBookingByReviewOrThrow(reviewId);
    if (booking.userId.toString() !== user.id) {
      throw new ForbiddenException('You can only delete your own review.');
    }
    booking.review = null;
    booking.set('rating', undefined);
    await booking.save();

    await this.recalcHotelAverage(booking);
    return { deleted: true };
  }

  async replyToReview(reviewId: string, user: AuthenticatedUser, dto: ReplyReviewDto) {
    const booking = await this.getBookingByReviewOrThrow(reviewId);
    const hotel = await this.hotelForBooking(booking);
    const ownsHotel = hotel && hotel.moderatorId.toString() === user.id;
    if (user.role !== UserRole.HOTEL_MODERATOR || !ownsHotel) {
      throw new ForbiddenException('You can only reply to reviews of your own hotel.');
    }
    booking.review!.reply = {
      text: dto.text,
      moderatorId: new Types.ObjectId(user.id),
      repliedAt: new Date(),
    } as NonNullable<HotelBooking['review']>['reply'];
    await booking.save();
    return this.reviewResponse(booking);
  }

  private groupOf(booking: HotelBooking): Group {
    if (booking.status === BookingStatus.CANCELLED || booking.status === BookingStatus.EXPIRED) {
      return 'cancelled';
    }
    if (this.checkoutOf(booking) <= this.todayUtcMidnight()) {
      return 'past';
    }
    return 'upcoming';
  }

  private displayStatus(booking: HotelBooking): string {
    if (booking.status === BookingStatus.CONFIRMED && this.checkoutOf(booking) <= this.todayUtcMidnight()) {
      return BookingStatus.COMPLETED;
    }
    return booking.status;
  }

  private isCompleted(booking: HotelBooking): boolean {
    const active = booking.status === BookingStatus.CONFIRMED || booking.status === BookingStatus.COMPLETED;
    return active && this.checkoutOf(booking) <= this.todayUtcMidnight();
  }

  private checkoutOf(booking: HotelBooking): Date {
    const checkout = this.toUtcMidnight(booking.startDate);
    checkout.setUTCDate(checkout.getUTCDate() + booking.nightsCount);
    return checkout;
  }

  private guestCounts(booking: HotelBooking) {
    const ages = booking.rooms.flatMap((room) => room.guestAges);
    const children = ages.filter((age) => age < ADULT_AGE).length;
    return { adults: ages.length - children, children, total: ages.length };
  }

  private refundPercentFor(hotel: Hotel | null, daysBefore: number): number {
    const tier = (hotel?.cancellationPolicies ?? []).find(
      (policy) =>
        daysBefore >= policy.daysBeforeService.startDay &&
        (policy.daysBeforeService.endDay === null || daysBefore < policy.daysBeforeService.endDay),
    );
    if (tier) {
      return tier.refundPercentage;
    }
    return 0;
  }

  private toSummary(booking: BookingDoc, { hotelsByRoom, roomInfo }: BookingContext) {
    const hotel = this.hotelFromMap(booking, hotelsByRoom);
    let hotelSummary: HotelSummaryInfo | null = null;
    if (hotel) {
      hotelSummary = { id: hotel._id.toString(), name: hotel.name };
    }
    return {
      id: booking._id.toString(),
      reference: booking._id.toString(),
      hotel: hotelSummary,
      rooms: booking.rooms.map((room) => {
        const info = roomInfo.get(room.roomId.toString());
        const childAges = room.guestAges.filter((age) => age < ADULT_AGE);
        let pricePerNight: number | null = null;
        if (typeof room.pricePerNight === 'number') {
          pricePerNight = room.pricePerNight;
        }
        let price: number | null = null;
        if (pricePerNight !== null) {
          price = pricePerNight * booking.nightsCount;
        }
        return {
          roomId: room.roomId.toString(),
          guests: room.guestAges.length,
          number: info?.number ?? null,
          type: info?.type ?? null,
          pricePerNight,
          adults: room.guestAges.length - childAges.length,
          childAges,
          price,
        };
      }),
      checkIn: booking.startDate,
      checkOut: this.checkoutOf(booking),
      nights: booking.nightsCount,
      guests: this.guestCounts(booking),
      total: booking.cost ?? null,
      status: this.displayStatus(booking),
      holdExpiresAt: booking.holdExpiresAt ?? null,
    };
  }

  private toDetail(booking: BookingDoc, context: BookingContext, refund: RefundResponseDto | null) {
    let review: ReviewResponseDto | null = null;
    if (booking.review) {
      review = this.reviewResponse(booking);
    }
    return {
      ...this.toSummary(booking, context),
      policiesAcceptedAt: booking.policiesAcceptedAt ?? null,
      payment: booking.payment ?? null,
      review,
      refund,
    };
  }

  private reviewResponse(booking: BookingDoc | HotelBooking) {
    const review = (booking as BookingDoc).review;
    if (!review) {
      return null;
    }
    const reviewId = (review as MaybeObjectId)._id?.toString() ?? null;
    let reply: ReviewReplyInfo | null = null;
    if (review.reply) {
      reply = {
        text: review.reply.text,
        moderatorId: review.reply.moderatorId.toString(),
        repliedAt: review.reply.repliedAt,
      };
    }
    return {
      id: reviewId,
      bookingId: (booking as BookingDoc)._id.toString(),
      rating: review.rating,
      comment: review.comment,
      reply,
    };
  }

  private async hotelForBooking(booking: HotelBooking): Promise<HotelRecord | null> {
    const roomId = booking.rooms[0]?.roomId;
    if (!roomId) {
      return null;
    }
    const room = await this.roomModel.findById(roomId).lean<RoomHotelIdRecord>().exec();
    if (!room) {
      return null;
    }
    return this.hotelModel.findById(room.hotelId).lean<HotelRecord>().exec();
  }

  private async bookingContext(bookings: HotelBooking[]): Promise<BookingContext> {
    const roomIds = [...new Set(bookings.flatMap((b) => b.rooms.map((r) => r.roomId.toString())))];
    const hotelsByRoom = new Map<string, HotelRecord>();
    const roomInfo = new Map<string, RoomInfo>();
    if (!roomIds.length) {
      return { hotelsByRoom, roomInfo };
    }
    const rooms = await this.roomModel
      .find({ _id: { $in: roomIds.map((id) => new Types.ObjectId(id)) } })
      .lean<Array<RoomContextRecord>>()
      .exec();
    const hotelIds = [...new Set(rooms.map((r) => r.hotelId.toString()))];
    const typeIds = [
      ...new Set(
        rooms.flatMap((r) => {
          if (r.roomTypeId) {
            return [r.roomTypeId.toString()];
          }
          return [];
        }),
      ),
    ];
    let typesPromise: Promise<Array<RoomTypeNameRecord>>;
    if (typeIds.length) {
      typesPromise = this.roomTypeModel
        .find({ _id: { $in: typeIds.map((id) => new Types.ObjectId(id)) } })
        .select('name')
        .lean<Array<RoomTypeNameRecord>>()
        .exec();
    } else {
      typesPromise = Promise.resolve([] as Array<RoomTypeNameRecord>);
    }
    const [hotels, types] = await Promise.all([
      this.hotelModel
        .find({ _id: { $in: hotelIds.map((id) => new Types.ObjectId(id)) } })
        .lean<Array<HotelRecord>>()
        .exec(),
      typesPromise,
    ]);
    const hotelById = new Map(hotels.map((h) => [h._id.toString(), h]));
    const typeName = new Map(types.map((t) => [t._id.toString(), t.name]));
    for (const room of rooms) {
      const hotel = hotelById.get(room.hotelId.toString());
      if (hotel) {
        hotelsByRoom.set(room._id.toString(), hotel);
      }
      let roomTypeName: string | null = null;
      if (room.roomTypeId) {
        roomTypeName = typeName.get(room.roomTypeId.toString()) ?? null;
      }
      roomInfo.set(room._id.toString(), {
        number: room.number ?? null,
        type: roomTypeName,
      });
    }
    return { hotelsByRoom, roomInfo };
  }

  private hotelFromMap(booking: HotelBooking, map: Map<string, HotelRecord>) {
    const roomId = booking.rooms[0]?.roomId?.toString();
    if (roomId) {
      return map.get(roomId) ?? null;
    }
    return null;
  }

  private async recalcHotelAverage(booking: HotelBooking): Promise<void> {
    const hotel = await this.hotelForBooking(booking);
    if (!hotel) {
      return;
    }
    const roomIds = await this.roomModel.find({ hotelId: hotel._id }).distinct('_id').exec();
    const reviewed = await this.bookingModel
      .find({ 'rooms.roomId': { $in: roomIds }, review: { $ne: null } })
      .select('review.rating')
      .lean<Array<BookingReviewRatingRecord>>()
      .exec();
    const ratings = reviewed.map((b) => b.review?.rating).filter((r): r is number => typeof r === 'number');
    let average = 0;
    if (ratings.length) {
      average = Math.round((ratings.reduce((s, r) => s + r, 0) / ratings.length) * 10) / 10;
    }
    await this.hotelModel.updateOne({ _id: hotel._id }, { $set: { averageRating: average } }).exec();
  }

  private async getOwnedBookingOrThrow(bookingId: string, userId: string): Promise<BookingDoc> {
    if (!isValidObjectId(bookingId)) {
      throw new NotFoundException('Reservation not found.');
    }
    const booking = (await this.bookingModel.findById(bookingId).exec()) as BookingDoc | null;
    if (!booking || booking.userId.toString() !== userId) {
      throw new NotFoundException('Reservation not found.');
    }
    return booking;
  }

  private async getBookingByReviewOrThrow(reviewId: string): Promise<BookingDoc> {
    if (!isValidObjectId(reviewId)) {
      throw new NotFoundException('Review not found.');
    }
    const booking = (await this.bookingModel
      .findOne({ 'review._id': new Types.ObjectId(reviewId) })
      .exec()) as BookingDoc | null;
    if (!booking || !booking.review) {
      throw new NotFoundException('Review not found.');
    }
    return booking;
  }

  private toUtcMidnight(value: Date): Date {
    const d = new Date(value);
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }

  private todayUtcMidnight(): Date {
    return this.toUtcMidnight(new Date());
  }
}
