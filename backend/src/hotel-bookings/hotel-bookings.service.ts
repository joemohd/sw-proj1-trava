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
  HotelCancellationQuoteDto,
  HotelCancelRefundSummaryDto,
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

  // ---- HTL-21, PAY-03, GEN-01: cancel -------------------------------------

  async cancellationQuote(bookingId: string, user: AuthenticatedUser): Promise<HotelCancellationQuoteDto> {
    return this.quote(await this.getOwnedBookingOrThrow(bookingId, user.id));
  }
  async cancel(bookingId: string, user: AuthenticatedUser): Promise<CancelHotelBookingResponseDto> {
    const booking = await this.getOwnedBookingOrThrow(bookingId, user.id);
    const quote = await this.quote(booking);
    const requestedAt = new Date();
    // HTL-21 / PAY-03: commit cancellation and the liability together, once.
    const cancelled = await this.bookingModel.findOneAndUpdate(
      { _id: booking._id, userId: booking.userId, status: BookingStatus.CONFIRMED, startDate: { $gt: this.toUtcMidnight(requestedAt) } },
      { $set: { status: BookingStatus.CANCELLED, cancellationRefund: { ...quote, requestedAt } } },
      { new: true },
    ).exec();
    if (!cancelled) throw new ConflictException('The reservation is no longer eligible for cancellation.');

    const refund = await this.issueCancellationRefund(cancelled);
    await this.notifyCancellation(cancelled, refund);
    return { id: bookingId, status: BookingStatus.CANCELLED, refund };
  }

  async retryCancellationRefund(bookingId: string, user: AuthenticatedUser): Promise<HotelCancelRefundSummaryDto> {
    const booking = await this.getOwnedBookingOrThrow(bookingId, user.id);
    if (booking.status !== BookingStatus.CANCELLED || !booking.cancellationRefund?.amount) {
      throw new BadRequestException('This reservation has no outstanding cancellation refund.');
    }
    return this.issueCancellationRefund(booking, true);
  }

  private async quote(booking: BookingDoc): Promise<HotelCancellationQuoteDto> {
    if (booking.status !== BookingStatus.CONFIRMED) {
      throw new BadRequestException('Only a Confirmed reservation can be cancelled.');
    }
    const daysBefore = Math.floor(
      (this.toUtcMidnight(booking.startDate).getTime() - this.todayUtcMidnight().getTime()) / DAY_MS,
    );
    if (daysBefore <= 0) {
      throw new BadRequestException('A reservation can only be cancelled before its check-in date.');
    }
    const hotel = await this.hotelForBooking(booking);
    if (!hotel) throw new ConflictException('The cancellation policy is unavailable.');
    const percent = this.refundPercentFor(hotel, daysBefore);
    return { percent, amount: Math.round(((booking.cost ?? 0) * percent) / 100) };
  }

  private async issueCancellationRefund(booking: BookingDoc, reconcile = false): Promise<HotelCancelRefundSummaryDto> {
    const snapshot = booking.cancellationRefund;
    if (!snapshot) throw new ConflictException('The cancellation refund is unavailable.');
    if (!snapshot.amount) return this.refundSummary(snapshot, null);

    try {
      if (!booking.payment?.paymentIntentId || !this.refundsService) {
        throw new Error('The booking has no refundable payment.');
      }
      // RefundsService reuses an existing record and the Stripe idempotency key.
      const refund = await this.refundsService.issue({
        bookingId: booking._id,
        bookingType: 'hotel',
        userId: booking.userId,
        paymentIntentId: booking.payment.paymentIntentId,
        amount: snapshot.amount,
      }, reconcile);
      if (!refund) throw new Error('No refund record was returned.');
      return this.refundSummary(snapshot, toRefundResponse(refund));
    } catch (error) {
      this.logger.error(`Could not initiate refund for hotel reservation ${booking._id.toString()}`, error);
      await this.bookingModel.updateOne(
        { _id: booking._id },
        { $set: { 'cancellationRefund.initiationFailed': true } },
      ).exec();
      return this.refundSummary({ amount: snapshot.amount, percent: snapshot.percent, requestedAt: snapshot.requestedAt, initiationFailed: true }, null);
    }
  }

  private refundSummary(
    snapshot: NonNullable<HotelBooking['cancellationRefund']>,
    details: RefundResponseDto | null,
  ): HotelCancelRefundSummaryDto {
    return {
      id: details?.id ?? null,
      percent: snapshot.percent,
      amount: snapshot.amount,
      status: details?.status ?? (snapshot.initiationFailed ? 'Failed' : snapshot.amount > 0 ? 'Pending' : 'none'),
      currency: details?.currency ?? 'usd',
      details,
      error: !details && snapshot.initiationFailed ? 'The refund could not be started.' : null,
    };
  }

  private async notifyCancellation(booking: BookingDoc, refund: HotelCancelRefundSummaryDto): Promise<void> {
    if (!this.notificationsService) return;
    const hotel = await this.hotelForBooking(booking).catch(() => null);
    const hotelName = hotel?.name ?? 'your hotel';
    const refundNote = {
      none: 'No refund applies under the cancellation policy.',
      Pending: refund.id ? 'Your refund has been initiated.' : 'Your refund has not been initiated yet.',
      Refunded: 'Your refund has been sent.',
      Failed: 'The refund could not be processed. Check your reservation for next steps.',
    }[refund.status];
    try {
      await this.notificationsService.create({
        userId: booking.userId,
        type: refund.id && refund.status !== 'Failed' ? NotificationType.REFUND_ISSUED : NotificationType.BOOKING_CANCELLED,
        title: `Hotel reservation at ${hotelName} cancelled`,
        message: `Your hotel reservation at ${hotelName} has been cancelled. ${refundNote}`,
        metadata: {
          bookingId: booking._id.toString(),
          bookingType: 'hotel',
          hotelId: hotel?._id?.toString() ?? null,
          refundPercentage: refund.percent,
          refundAmount: refund.amount,
          refundId: refund.id ?? null,
        },
      });
    } catch (error) {
      this.logger.warn(`Failed to send cancellation notification for hotel booking ${booking._id.toString()}: ${String(error)}`);
    }
  }

  // ---- HTL-23: submit / edit / delete review ------------------------------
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
      cancellationRefund: booking.cancellationRefund
        ? this.refundSummary(booking.cancellationRefund, refund)
        : null,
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
