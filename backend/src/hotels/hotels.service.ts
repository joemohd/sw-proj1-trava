import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { type Connection, isValidObjectId, type Model, Types } from 'mongoose';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { rethrowProviderError } from '../common/providers/profile.rules.js';
import { City } from '../database/schemas/city.schema.js';
import { Country } from '../database/schemas/country.schema.js';
import { BookingStatus, HotelBooking } from '../database/schemas/expense.schema.js';
import { Hotel, ProviderStatus, Room, RoomStatus, RoomType } from '../database/schemas/provider.schema.js';
import { User, UserActivityStatus, UserRole } from '../database/schemas/user.schema.js';
import { AvailabilityQueryDto } from './dto/availability-query.dto.js';
import { CreateHotelDto } from './dto/create-hotel.dto.js';
import { CreateRoomDto } from './dto/create-room.dto.js';
import { DateRangeDto } from './dto/date-range.dto.js';
import { HotelDetailsQueryDto } from './dto/hotel-details-query.dto.js';
import { HotelProfileDto } from './dto/hotel-profile.dto.js';
import { UpdateAvailabilityDto } from './dto/update-availability.dto.js';
import { UpdateHotelDto } from './dto/update-hotel.dto.js';
import { UpdateHotelPoliciesDto } from './dto/update-hotel-policies.dto.js';
import { UpdateRoomDto } from './dto/update-room.dto.js';
import { SearchHotelsDto } from './dto/search-hotels.dto.js';
import { AvailableRoomsQueryDto } from './dto/available-rooms-query.dto.js';
import { ListReservationsDto } from './dto/list-reservations.dto.js';
import { ListHotelReviewsDto } from './dto/list-hotel-reviews.dto.js';
import { ListCitiesQueryDto, ListRoomsQueryDto } from './dto/list-rooms.dto.js';
import { CityOptionDto, HotelRoomsPageDto, MyHotelResponseDto } from './dto/hotel-responses.dto.js';

interface DateRange {
  startDate: Date;
  endDate: Date;
}

interface RoomRecord extends Room {
  _id: Types.ObjectId;
}

interface HotelRecord extends Hotel {
  _id: Types.ObjectId;
}

interface HotelBookingRecord extends HotelBooking {
  _id: Types.ObjectId;
}

interface ReviewAuthorRecord {
  _id: Types.ObjectId;
  fullName?: string;
  status?: UserActivityStatus;
}

interface ObjectIdRecord {
  _id: Types.ObjectId;
}

interface CitySummaryRecord {
  _id: Types.ObjectId;
  name: string;
  countryId: Types.ObjectId;
}

interface CountrySummaryRecord {
  _id: Types.ObjectId;
  name: string;
}

interface CityCountryRefRecord {
  countryId: Types.ObjectId;
}

interface ReservationRoomRecord {
  roomId: Types.ObjectId;
  guestAges: number[];
}

interface ErrorWithCode {
  code?: unknown;
}

interface ReviewReplyView {
  text: string;
  repliedAt: Date;
}

const DELETED_USER_NAME = 'Deleted user';

@Injectable()
export class HotelsService {
  constructor(
    @InjectModel(Hotel.name) private readonly hotelModel: Model<Hotel>,
    @InjectModel(Room.name) private readonly roomModel: Model<Room>,
    @InjectModel(RoomType.name) private readonly roomTypeModel: Model<RoomType>,
    @InjectModel(HotelBooking.name) private readonly hotelBookingModel: Model<HotelBooking>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(City.name) private readonly cityModel: Model<City>,
    @InjectModel(Country.name) private readonly countryModel: Model<Country>,
    @InjectConnection() private readonly connection: Connection,
  ) { }

  async create(admin: AuthenticatedUser, dto: CreateHotelDto): Promise<HotelProfileDto> {
    if (admin.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Administrator access is required.');
    }
    try {
      return await this.connection.transaction(async (session) => {
        const moderatorId = new Types.ObjectId(dto.moderatorId);
        const moderator = await this.userModel.exists({ _id: moderatorId, role: UserRole.HOTEL_MODERATOR }).session(session).exec();
        if (!moderator) {
          throw new BadRequestException('moderatorId must refer to a hotel moderator.');
        }
        const countryId = await this.countryForCity(dto.cityId, dto.countryId, session);
        const [hotel] = await this.hotelModel.create([{
          name: dto.name, address: dto.address, cityId: new Types.ObjectId(dto.cityId), moderatorId,
          description: dto.description, imageUrls: dto.imageUrls ?? [], starClass: dto.starClass, amenities: dto.amenities ?? [],
        }], { session });
        return this.toProfile(hotel, countryId);
      });
    } catch (error) { rethrowProviderError(error); }
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateHotelDto): Promise<HotelProfileDto> {
    if (user.role !== UserRole.HOTEL_MODERATOR) {
      throw new ForbiddenException('Hotel moderator access is required.');
    }
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('Provide at least one profile field to update.');
    }
    if (dto.countryId !== undefined && dto.cityId === undefined) {
      throw new BadRequestException('Provide cityId when changing countryId.');
    }
    const ownerFilter = { _id: id, moderatorId: new Types.ObjectId(user.id) };
    const existing = await this.hotelModel.findOne(ownerFilter).lean<HotelRecord>().exec();
    if (!existing) {
      throw new NotFoundException('Hotel not found or not assigned to you.');
    }
    const countryId = await this.countryForCity(dto.cityId ?? existing.cityId.toString(), dto.countryId);
    const fields: Partial<Hotel> = {};
    if (dto.name !== undefined) {
      fields.name = dto.name;
    }
    if (dto.address !== undefined) {
      fields.address = dto.address;
    }
    if (dto.cityId !== undefined) {
      fields.cityId = new Types.ObjectId(dto.cityId);
    }
    if (dto.description !== undefined) {
      fields.description = dto.description;
    }
    if (dto.imageUrls !== undefined) {
      fields.imageUrls = dto.imageUrls;
    }
    if (dto.starClass !== undefined) {
      fields.starClass = dto.starClass;
    }
    if (dto.amenities !== undefined) {
      fields.amenities = dto.amenities;
    }
    const hotel = await this.hotelModel.findOneAndUpdate(ownerFilter, { $set: fields }, { returnDocument: 'after', runValidators: true }).lean<HotelRecord>().exec();
    if (!hotel) {
      throw new NotFoundException('Hotel not found or not assigned to you.');
    }
    return this.toProfile(hotel, countryId);
  }

  async findMine(user: AuthenticatedUser): Promise<MyHotelResponseDto> {
    if (user.role !== UserRole.HOTEL_MODERATOR) {
      throw new ForbiddenException('Hotel moderator access is required.');
    }
    const hotel = await this.hotelModel.findOne({ moderatorId: new Types.ObjectId(user.id) }).exec();
    if (!hotel) {
      throw new NotFoundException('No hotel is assigned to your account.');
    }
    const city = await this.cityModel.findById(hotel.cityId).lean<CitySummaryRecord>().exec();
    let country: CountrySummaryRecord | null = null;
    if (city) {
      country = await this.countryModel.findById(city.countryId).lean<CountrySummaryRecord>().exec();
    }
    return {
      ...this.hotelDetails(hotel),
      countryId: city?.countryId.toString() ?? '',
      city: city?.name ?? null,
      country: country?.name ?? null,
      status: hotel.status,
    };
  }

  async listRooms(hotelId: string, user: AuthenticatedUser, query: ListRoomsQueryDto): Promise<HotelRoomsPageDto> {
    const hotel = await this.findOwnedHotelOrThrow(hotelId, user);
    const page = query.page ?? 1;
    const pageSize = 10;
    const filter = { hotelId: hotel._id };
    const [rooms, total, roomTypes] = await Promise.all([
      this.roomModel.find(filter).sort({ number: 1 }).skip((page - 1) * pageSize).limit(pageSize).exec(),
      this.roomModel.countDocuments(filter).exec(),
      this.roomTypesForHotel(hotel._id),
    ]);
    return {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      items: rooms.map((room) => this.roomResponse(room, roomTypes.get(room.roomTypeId.toString()) ?? null)),
    };
  }

  async listCities(query: ListCitiesQueryDto): Promise<CityOptionDto[]> {
    const filter: Record<string, unknown> = {};
    if (query.countryId) {
      filter.countryId = new Types.ObjectId(query.countryId);
    }
    const cities = await this.cityModel
      .find(filter)
      .sort({ name: 1 })
      .lean<CitySummaryRecord[]>()
      .exec();
    if (!cities.length) {
      return [];
    }
    const countryIds = [...new Set(cities.map((c) => c.countryId.toString()))].map((id) => new Types.ObjectId(id));
    const countries = await this.countryModel
      .find({ _id: { $in: countryIds } })
      .lean<CountrySummaryRecord[]>()
      .exec();
    const countryMap = new Map(countries.map((c) => [c._id.toString(), c.name]));
    return cities.map((city) => ({
      id: city._id.toString(),
      name: city.name,
      countryId: city.countryId.toString(),
      countryName: countryMap.get(city.countryId.toString()) ?? '',
    }));
  }

  async getHotelDetails(hotelId: string, query: HotelDetailsQueryDto) {
    const hotel = await this.findHotelOrThrow(hotelId);
    if (hotel.status !== ProviderStatus.ACTIVE) {
      throw new NotFoundException('Hotel not found.');
    }
    const roomIds = await this.roomModel.find({ hotelId: hotel._id }).distinct('_id').exec();
    const [reviewCount, { cityNames, countryNames }] = await Promise.all([
      this.hotelBookingModel.countDocuments(this.visibleReviewsFilter(roomIds)).exec(),
      this.locationNames([hotel]),
    ]);
    const cityKey = hotel.cityId.toString();
    let averageRating = 0;
    if (reviewCount) {
      averageRating = hotel.averageRating;
    }
    const details = {
      ...this.hotelDetails(hotel),
      city: cityNames.get(cityKey) ?? null,
      country: countryNames.get(cityKey) || null,
      reviewCount,
      averageRating,
    };
    const hasCheckIn = query.checkIn !== undefined;
    const hasCheckOut = query.checkOut !== undefined;
    if (hasCheckIn !== hasCheckOut) {
      throw new BadRequestException('checkIn and checkOut must be supplied together.');
    }
    if (!hasCheckIn || !hasCheckOut) {
      return details;
    }
    const stay = this.parseRange({ startDate: query.checkIn!, endDate: query.checkOut! });
    const rooms = await this.roomModel.find({ hotelId: hotel._id, status: RoomStatus.ACTIVE }).exec();
    const bookings = await this.protectedBookingsForRooms(rooms.map((room) => room._id));
    const roomTypes = await this.roomTypesForHotel(hotel._id);
    return {
      ...details, checkIn: stay.startDate, checkOut: stay.endDate,
      availableRooms: rooms.filter((room) => this.isBookable(room, stay, bookings)).map((room) => this.roomResponse(room, roomTypes.get(room.roomTypeId.toString()) ?? null))
    };
  }

  async createRoom(hotelId: string, user: AuthenticatedUser, dto: CreateRoomDto) {
    const hotel = await this.findOwnedHotelOrThrow(hotelId, user);
    const typeName = dto.type.trim();
    if (!typeName) {
      throw new BadRequestException('type cannot be empty.');
    }
    const roomType = await this.roomTypeModel.findOneAndUpdate({ hotelId: hotel._id, name: typeName },
      { $setOnInsert: { hotelId: hotel._id, name: typeName } }, { new: true, upsert: true, setDefaultsOnInsert: true }).exec();
    try {
      const room = await this.roomModel.create({
        hotelId: hotel._id, number: dto.number, roomTypeId: roomType._id, bedCount: dto.bedCount,
        maxOccupancy: dto.maxOccupancy, pricePerNight: dto.pricePerNight, availability: [], blockedDates: [], status: RoomStatus.ACTIVE
      });
      return this.roomResponse(room, roomType.name);
    } catch (error) { if (isDuplicateKeyError(error)) {
      throw new ConflictException('A room with this number already exists in this hotel.');
    } throw error; }
  }

  async addAvailability(hotelId: string, roomId: string, user: AuthenticatedUser, dto: DateRangeDto) {
    await this.findOwnedHotelOrThrow(hotelId, user); const room = await this.findRoomOrThrow(hotelId, roomId);
    room.availability = this.normaliseRanges([...(room.availability ?? []), this.parseRange(dto)]); await room.save();
    return this.roomResponse(room, await this.roomTypeName(room.roomTypeId));
  }

  async updateRoom(hotelId: string, roomId: string, user: AuthenticatedUser, dto: UpdateRoomDto) {
    await this.findOwnedHotelOrThrow(hotelId, user); const room = await this.findRoomOrThrow(hotelId, roomId);
    if (!Object.keys(dto).length) {
      throw new BadRequestException('Provide at least one room field to update.');
    }
    if (dto.availability !== undefined) { const availability = this.normaliseRanges(dto.availability); await this.assertProtectedReservationsRemainBookable(room._id, availability); room.availability = availability; }
    if (dto.status === RoomStatus.DEACTIVATED) {
      await this.assertNoProtectedReservations(room._id, 'deactivate');
    }
    if (dto.bedCount !== undefined) {
      room.bedCount = dto.bedCount;
    }
    if (dto.maxOccupancy !== undefined) {
      room.maxOccupancy = dto.maxOccupancy;
    }
    if (dto.pricePerNight !== undefined) {
      room.pricePerNight = dto.pricePerNight;
    }
    if (dto.status !== undefined) {
      room.status = dto.status;
    }
    await room.save(); return this.roomResponse(room, await this.roomTypeName(room.roomTypeId));
  }

  async updateAvailability(hotelId: string, roomId: string, user: AuthenticatedUser, dto: UpdateAvailabilityDto) {
    await this.findOwnedHotelOrThrow(hotelId, user); const room = await this.findRoomOrThrow(hotelId, roomId); const range = this.parseRange(dto);
    if (dto.action === 'block') { await this.assertNoProtectedReservationsOverlapping(room._id, range, 'block'); room.blockedDates = this.normaliseRanges([...(room.blockedDates ?? []), range]); }
    else {
      room.blockedDates = this.subtractRange(room.blockedDates ?? [], range);
    }
    await room.save(); return this.roomResponse(room, await this.roomTypeName(room.roomTypeId));
  }

  async deleteRoom(hotelId: string, roomId: string, user: AuthenticatedUser) {
    await this.findOwnedHotelOrThrow(hotelId, user); const room = await this.findRoomOrThrow(hotelId, roomId);
    if (await this.hotelBookingModel.countDocuments({ 'rooms.roomId': room._id }).exec() > 0) {
      throw new ConflictException('A room that has been reserved cannot be deleted. Deactivate it instead.');
    }
    await room.deleteOne(); return { message: 'Room deleted.' };
  }

  async getAvailability(hotelId: string, user: AuthenticatedUser, query: AvailabilityQueryDto) {
    const hotel = await this.findOwnedHotelOrThrow(hotelId, user); const period = this.parseRange(query);
    const rooms = await this.roomModel.find({ hotelId: hotel._id }).exec(); const bookings = await this.protectedBookingsForRooms(rooms.map((room) => room._id));
    const roomTypes = await this.roomTypesForHotel(hotel._id);
    return {
      hotelId: hotel._id.toString(), startDate: period.startDate, endDate: period.endDate, rooms: rooms.map((room) => {
        const booking = this.bookingOverlappingRoom(room._id, period, bookings); const bookable = this.isBookable(room, period, bookings);
        let availabilityStatus: 'available' | 'booked' | 'blocked';
        if (booking) {
          availabilityStatus = 'booked';
        } else if (bookable) {
          availabilityStatus = 'available';
        } else {
          availabilityStatus = 'blocked';
        }
      return { ...this.roomResponse(room, roomTypes.get(room.roomTypeId.toString()) ?? null), availabilityStatus, reservationReference: booking?._id.toString() ?? null, deactivated: room.status === RoomStatus.DEACTIVATED };
      })
    };
  }

  async updatePolicies(hotelId: string, user: AuthenticatedUser, dto: UpdateHotelPoliciesDto) {
    const hotel = await this.findOwnedHotelOrThrow(hotelId, user); const checkInTime = this.timeToMinutes(dto.checkInTime, 'checkInTime'); const checkOutTime = this.timeToMinutes(dto.checkOutTime, 'checkOutTime');
    const tiers = [...dto.cancellationTiers].sort((a, b) => a.daysBeforeCheckIn - b.daysBeforeCheckIn);
    hotel.checkingPolicy = { checkInTime, checkOutTime }; hotel.cancellationPolicies = tiers.map((tier, index) => ({ daysBeforeService: { startDay: tier.daysBeforeCheckIn, endDay: tiers[index + 1]?.daysBeforeCheckIn ?? null }, refundPercentage: tier.refundPercentage }));
    await hotel.save(); return this.hotelPolicyResponse(hotel);
  }

  async searchHotels(dto: SearchHotelsDto) {
    const stay = this.parseRange({ startDate: dto.checkIn, endDate: dto.checkOut });
    if (stay.startDate < this.todayUtcMidnight()) {
      throw new BadRequestException('checkIn cannot be in the past.');
    }

    const cityIds = await this.resolveCityIds(dto.city, dto.country);
    if (cityIds !== null && cityIds.length === 0) {
      return this.paginate([], dto.page, dto.limit);
    }

    const hotelFilter: Record<string, unknown> = { status: ProviderStatus.ACTIVE };
    if (cityIds !== null) {
      hotelFilter.cityId = { $in: cityIds };
    }
    const hotels = await this.hotelModel.find(hotelFilter).exec();
    if (!hotels.length) {
      return this.paginate([], dto.page, dto.limit);
    }

    const rooms = await this.roomModel.find({ hotelId: { $in: hotels.map((hotel) => hotel._id) } }).exec();
    const activeRooms = rooms.filter((room) => room.status === RoomStatus.ACTIVE);
    const ratedHotels = new Set(hotels.filter((hotel) => hotel.averageRating > 0).map((hotel) => hotel._id.toString()));
    const ratedRooms = rooms.filter((room) => ratedHotels.has(room.hotelId.toString()));
    const ratedRoomHotels = new Map(
      ratedRooms.map((room) => [room._id.toString(), room.hotelId.toString()]),
    );
    let reviewedRoomsPromise: Promise<Types.ObjectId[]> | Types.ObjectId[];
    if (ratedRoomHotels.size) {
      reviewedRoomsPromise = this.hotelBookingModel.distinct(
        'rooms.roomId',
        this.visibleReviewsFilter(ratedRooms.map((room) => room._id)),
      ).exec() as Promise<Types.ObjectId[]>;
    } else {
      reviewedRoomsPromise = [];
    }
    const [bookings, reviewedRooms] = await Promise.all([
      this.protectedBookingsForRooms(activeRooms.map((room) => room._id)),
      reviewedRoomsPromise,
    ]);
    const hotelsWithReviews = new Set(reviewedRooms.map((roomId) => ratedRoomHotels.get(roomId.toString())));

    const freeByHotel = new Map<string, RoomRecord[]>();
    for (const room of activeRooms) {
      if (!this.isBookable(room, stay, bookings)) {
        continue;
      }
      const key = room.hotelId.toString();
      const list = freeByHotel.get(key) ?? [];
      list.push(room);
      freeByHotel.set(key, list);
    }

    const { cityNames, countryNames } = await this.locationNames(hotels);
    const nights = this.nightsBetween(stay);

    const results = [];
    for (const hotel of hotels) {
      const free = freeByHotel.get(hotel._id.toString()) ?? [];
      if (free.length < dto.rooms) {
        continue;
      }
      const topOccupancy = [...free].sort((a, b) => b.maxOccupancy - a.maxOccupancy).slice(0, dto.rooms).reduce((sum, room) => sum + room.maxOccupancy, 0);
      if (topOccupancy < dto.guests) {
        continue;
      }
      const cheapest = Math.min(...free.map((room) => room.pricePerNight));
      if (dto.minPrice !== undefined && cheapest < dto.minPrice) {
        continue;
      }
      if (dto.maxPrice !== undefined && cheapest > dto.maxPrice) {
        continue;
      }
      let averageRating = 0;
      if (hotelsWithReviews.has(hotel._id.toString())) {
        averageRating = hotel.averageRating;
      }
      if (dto.minRating !== undefined && averageRating < dto.minRating) {
        continue;
      }
      results.push({
        id: hotel._id.toString(), name: hotel.name, cityId: hotel.cityId.toString(),
        city: cityNames.get(hotel.cityId.toString()) ?? null, country: countryNames.get(hotel.cityId.toString()) ?? null,
        starClass: hotel.starClass, averageRating, imageUrls: hotel.imageUrls ?? [],
        cheapestRoomPrice: cheapest, totalStayPrice: cheapest * nights, freeRoomsCount: free.length, nights,
      });
    }

    let direction = 1;
    if (dto.sortOrder === 'desc') {
      direction = -1;
    }
    if (dto.sortBy === 'price') {
      results.sort((a, b) => (a.cheapestRoomPrice - b.cheapestRoomPrice) * direction);
    }
    else if (dto.sortBy === 'rating') {
      results.sort((a, b) => (a.averageRating - b.averageRating) * direction);
    }

    return this.paginate(results, dto.page, dto.limit);
  }

  async availableRooms(hotelId: string, dto: AvailableRoomsQueryDto) {
    const hotel = await this.findHotelOrThrow(hotelId);
    const stay = this.parseRange({ startDate: dto.checkIn, endDate: dto.checkOut });
    if (stay.startDate < this.todayUtcMidnight()) {
      throw new BadRequestException('checkIn cannot be in the past.');
    }
    const nights = this.nightsBetween(stay);

    if (hotel.status !== ProviderStatus.ACTIVE) {
      return { hotelId: hotel._id.toString(), checkIn: stay.startDate, checkOut: stay.endDate, nights, rooms: [] };
    }

    const rooms = await this.roomModel.find({ hotelId: hotel._id, status: RoomStatus.ACTIVE }).exec();
    const bookings = await this.protectedBookingsForRooms(rooms.map((room) => room._id));
    const roomTypes = await this.roomTypesForHotel(hotel._id);

    const available = rooms
      .filter((room) => this.isBookable(room, stay, bookings))
      .filter((room) => {
        if (dto.guests) {
          return room.maxOccupancy >= dto.guests;
        }
        return true;
      })
      .map((room) => ({ ...this.roomResponse(room, roomTypes.get(room.roomTypeId.toString()) ?? null), totalStayPrice: room.pricePerNight * nights }));

    return { hotelId: hotel._id.toString(), checkIn: stay.startDate, checkOut: stay.endDate, nights, rooms: available };
  }

  async reservationsForHotel(hotelId: string, user: AuthenticatedUser, dto: ListReservationsDto) {
    const hotel = await this.findHotelOrThrow(hotelId);
    if (hotel.moderatorId.toString() !== user.id) {
      throw new ForbiddenException('You can only view reservations for your own hotel.');
    }

    const roomIds = await this.roomModel.find({ hotelId: hotel._id }).distinct('_id').exec();
    const filter: Record<string, unknown> = { 'rooms.roomId': { $in: roomIds } };
    if (dto.status) {
      filter.status = dto.status;
    }

    const [docs, total] = await Promise.all([
      this.hotelBookingModel.find(filter).sort({ startDate: 1 }).skip((dto.page - 1) * dto.limit).limit(dto.limit).populate('userId', 'email firstName lastName name').lean().exec(),
      this.hotelBookingModel.countDocuments(filter).exec(),
    ]);

    const items = (docs as Array<Record<string, any>>).map((booking) => ({
      id: booking._id.toString(),
      guest: booking.userId ?? null,
      rooms: booking.rooms.map((room: ReservationRoomRecord) => ({ roomId: room.roomId.toString(), guests: room.guestAges.length })),
      checkIn: booking.startDate,
      checkOut: this.addNights(booking.startDate, booking.nightsCount),
      nights: booking.nightsCount,
      status: booking.status,
      total: booking.cost ?? null,
    }));
    return { page: dto.page, limit: dto.limit, total, totalPages: Math.ceil(total / dto.limit), items };
  }

  async listHotelReviews(hotelId: string, dto: ListHotelReviewsDto) {
    const hotel = await this.findHotelOrThrow(hotelId);
    const roomIds = await this.roomModel.find({ hotelId: hotel._id }).distinct('_id').exec();
    const filter = this.visibleReviewsFilter(roomIds);

    const [docs, total] = await Promise.all([
      this.hotelBookingModel.find(filter).sort({ 'review.createdAt': -1 }).skip((dto.page - 1) * dto.limit).limit(dto.limit).populate('userId', 'fullName status').lean().exec(),
      this.hotelBookingModel.countDocuments(filter).exec(),
    ]);

    const items = (docs as Array<Record<string, any>>).map((booking) => {
      const review = booking.review;
      let reply: ReviewReplyView | null = null;
      if (review.reply) {
        reply = { text: review.reply.text, repliedAt: review.reply.repliedAt };
      }
      return {
        id: review._id?.toString() ?? null,
        rating: review.rating,
        comment: review.comment,
        reply,
        createdAt: review.createdAt ?? null,
        user: this.reviewAuthor(booking.userId as ReviewAuthorRecord | null),
      };
    });
    let averageRating = 0;
    if (total) {
      averageRating = hotel.averageRating;
    }
    return { averageRating, ratingsCount: total, page: dto.page, limit: dto.limit, total, totalPages: Math.ceil(total / dto.limit), items };
  }

  private visibleReviewsFilter(roomIds: Types.ObjectId[]) {
    return { 'rooms.roomId': { $in: roomIds }, review: { $ne: null }, 'review.isHidden': { $ne: true } };
  }

  private reviewAuthor(user: ReviewAuthorRecord | null) {
    if (!user) {
      return null;
    }
    const deleted = user.status === UserActivityStatus.INACTIVE;
    let id: string | null;
    let fullName: string;
    if (deleted) {
      id = null;
      fullName = DELETED_USER_NAME;
    } else {
      id = user._id.toString();
      fullName = user.fullName ?? DELETED_USER_NAME;
    }
    return {
      _id: user._id.toString(),
      id,
      fullName,
    };
  }

  private async resolveCityIds(cityName?: string, countryName?: string): Promise<Types.ObjectId[] | null> {
    if (!cityName && !countryName) {
      return null;
    }
    const nameFilter: Record<string, unknown> = {};
    if (cityName) {
      nameFilter.name = { $regex: `^${this.escapeRegex(cityName)}$`, $options: 'i' };
    }
    let countryFilter: Record<string, unknown> = {};
    if (countryName) {
      const countries = await this.countryModel.find({ name: { $regex: `^${this.escapeRegex(countryName)}$`, $options: 'i' } }).select('_id').lean<ObjectIdRecord[]>().exec();
      countryFilter = { countryId: { $in: countries.map((country) => country._id) } };
    }
    const cities = await this.cityModel.find({ ...nameFilter, ...countryFilter }).select('_id').lean<ObjectIdRecord[]>().exec();
    return cities.map((city) => city._id);
  }

  private async locationNames(hotels: HotelRecord[]) {
    const cityIds = [...new Set(hotels.map((hotel) => hotel.cityId.toString()))];
    const cities = await this.cityModel.find({ _id: { $in: cityIds.map((id) => new Types.ObjectId(id)) } }).lean<CitySummaryRecord[]>().exec();
    const countryIds = [...new Set(cities.map((city) => city.countryId.toString()))];
    const countries = await this.countryModel.find({ _id: { $in: countryIds.map((id) => new Types.ObjectId(id)) } }).lean<CountrySummaryRecord[]>().exec();
    const countryName = new Map(countries.map((country) => [country._id.toString(), country.name]));
    const cityNames = new Map<string, string>();
    const countryNames = new Map<string, string>();
    for (const city of cities) {
      cityNames.set(city._id.toString(), city.name);
      countryNames.set(city._id.toString(), countryName.get(city.countryId.toString()) ?? '');
    }
    return { cityNames, countryNames };
  }

  private nightsBetween(range: DateRange): number { return Math.round((range.endDate.getTime() - range.startDate.getTime()) / 86400000); }
  private addNights(start: Date, nights: number): Date { const date = new Date(start); date.setUTCHours(0, 0, 0, 0); date.setUTCDate(date.getUTCDate() + nights); return date; }
  private todayUtcMidnight(): Date { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())); }
  private paginate<T>(items: T[], page: number, limit: number) { const total = items.length; const start = (page - 1) * limit; return { page, limit, total, totalPages: Math.ceil(total / limit), items: items.slice(start, start + limit) }; }
  private escapeRegex(input: string): string { return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  private async countryForCity(cityId: string, expectedCountryId?: string, session: import('mongoose').ClientSession | null = null): Promise<string> {
    const city = await this.cityModel.findById(cityId).session(session).lean<CityCountryRefRecord>().exec();
    if (!city) {
      throw new BadRequestException('cityId does not match a known city.');
    } const countryId = city.countryId.toString();
    if (expectedCountryId !== undefined && !city.countryId.equals(expectedCountryId)) {
      throw new BadRequestException('The city does not belong to the selected country.');
    }
    if (!await this.countryModel.exists({ _id: city.countryId }).session(session).exec()) {
      throw new BadRequestException('countryId does not match a known country.');
    } return countryId;
  }
  private toProfile(hotel: HotelRecord, countryId: string): HotelProfileDto { return { id: hotel._id.toString(), name: hotel.name, address: hotel.address, cityId: hotel.cityId.toString(), countryId, description: hotel.description ?? '', imageUrls: hotel.imageUrls, starClass: hotel.starClass, amenities: hotel.amenities }; }
  private async findHotelOrThrow(id: string) { if (!isValidObjectId(id)) {
    throw new NotFoundException('Hotel not found.');
  } const hotel = await this.hotelModel.findById(id).exec(); if (!hotel) {
    throw new NotFoundException('Hotel not found.');
  } return hotel; }
  private async findOwnedHotelOrThrow(id: string, user: AuthenticatedUser) { const hotel = await this.findHotelOrThrow(id); if (hotel.moderatorId.toString() !== user.id) {
    throw new ForbiddenException('You can only manage rooms for your own hotel.');
  } return hotel; }
  private async findRoomOrThrow(hotelId: string, roomId: string) { if (!isValidObjectId(roomId) || !isValidObjectId(hotelId)) {
    throw new NotFoundException('Room not found.');
  } const room = await this.roomModel.findOne({ _id: roomId, hotelId: new Types.ObjectId(hotelId) }).exec(); if (!room) {
    throw new NotFoundException('Room not found.');
  } return room; }
  private async roomTypeName(id: Types.ObjectId): Promise<string | null> { return (await this.roomTypeModel.findById(id).exec())?.name ?? null; }
  private async roomTypesForHotel(id: Types.ObjectId): Promise<Map<string, string>> { const types = await this.roomTypeModel.find({ hotelId: id }).exec(); return new Map(types.map((type) => [type._id.toString(), type.name])); }
  private hotelDetails(hotel: HotelRecord) {
    let checkInTime: string | null = null;
    let checkOutTime: string | null = null;
    if (hotel.checkingPolicy) {
      checkInTime = this.minutesToTime(hotel.checkingPolicy.checkInTime);
      checkOutTime = this.minutesToTime(hotel.checkingPolicy.checkOutTime);
    }
    return {
      id: hotel._id.toString(),
      name: hotel.name,
      description: hotel.description ?? null,
      address: hotel.address,
      cityId: hotel.cityId.toString(),
      imageUrls: hotel.imageUrls ?? [],
      starClass: hotel.starClass,
      amenities: hotel.amenities ?? [],
      checkInTime,
      checkOutTime,
      cancellationTiers: this.cancellationTiers(hotel),
      averageRating: hotel.averageRating,
    };
  }
  private hotelPolicyResponse(hotel: HotelRecord) {
    let checkInTime: string | null = null;
    let checkOutTime: string | null = null;
    if (hotel.checkingPolicy) {
      checkInTime = this.minutesToTime(hotel.checkingPolicy.checkInTime);
      checkOutTime = this.minutesToTime(hotel.checkingPolicy.checkOutTime);
    }
    return {
      hotelId: hotel._id.toString(),
      checkInTime,
      checkOutTime,
      cancellationTiers: this.cancellationTiers(hotel),
    };
  }
  private cancellationTiers(hotel: Hotel) { return [...(hotel.cancellationPolicies ?? [])].sort((a, b) => a.daysBeforeService.startDay - b.daysBeforeService.startDay).map((tier) => ({ daysBeforeCheckIn: tier.daysBeforeService.startDay, refundPercentage: tier.refundPercentage })); }
  private roomResponse(room: RoomRecord, type: string | null) { return { id: room._id.toString(), number: room.number, type, bedCount: room.bedCount, maxOccupancy: room.maxOccupancy, pricePerNight: room.pricePerNight, status: room.status, availability: this.serialiseRanges(room.availability ?? []), blockedDates: this.serialiseRanges(room.blockedDates ?? []) }; }
  private serialiseRanges(ranges: DateRange[]) { return ranges.map((range) => ({ startDate: this.toDateOnly(range.startDate), endDate: this.toDateOnly(range.endDate) })); }
  private parseRange(input: DateRangeDto): DateRange { const startDate = this.parseDate(input.startDate, 'startDate'); const endDate = this.parseDate(input.endDate, 'endDate'); if (endDate <= startDate) {
    throw new BadRequestException('endDate must be after startDate.');
  } return { startDate, endDate }; }
  private normaliseRanges(ranges: Array<DateRange | DateRangeDto>): DateRange[] { const values = ranges.map((range) => this.parseRange({ startDate: this.toDateOnly(range.startDate), endDate: this.toDateOnly(range.endDate) })).sort((a, b) => a.startDate.getTime() - b.startDate.getTime()); for (let i = 1; i < values.length; i++) {
    if (this.rangesOverlap(values[i - 1], values[i])) {
      throw new ConflictException('Date ranges must not overlap.');
    }
  } return values; }
  private parseDate(value: string, field: string): Date { if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestException(`${field} must use YYYY-MM-DD format.`);
  } const date = new Date(`${value}T00:00:00.000Z`); if (Number.isNaN(date.getTime()) || this.toDateOnly(date) !== value) {
    throw new BadRequestException(`${field} must be a real calendar date.`);
  } return date; }
  private toDateOnly(value: Date | string): string { return new Date(value).toISOString().slice(0, 10); }
  private rangesOverlap(a: DateRange, b: DateRange) { return a.startDate < b.endDate && a.endDate > b.startDate; }
  private rangeContains(a: DateRange, b: DateRange) { return a.startDate <= b.startDate && a.endDate >= b.endDate; }
  private subtractRange(ranges: DateRange[], remove: DateRange): DateRange[] { const result: DateRange[] = []; for (const range of ranges) { if (!this.rangesOverlap(range, remove)) { result.push(range); continue; } if (range.startDate < remove.startDate) {
    result.push({ startDate: range.startDate, endDate: remove.startDate });
  } if (range.endDate > remove.endDate) {
    result.push({ startDate: remove.endDate, endDate: range.endDate });
  } } return result; }
  private isBookable(room: RoomRecord, period: DateRange, bookings: HotelBookingRecord[]) { if (room.status !== RoomStatus.ACTIVE) {
    return false;
  } if (!(room.availability ?? []).some((range) => this.rangeContains(range, period))) {
    return false;
  } if ((room.blockedDates ?? []).some((range) => this.rangesOverlap(range, period))) {
    return false;
  } return !this.bookingOverlappingRoom(room._id, period, bookings); }
  private async protectedBookingsForRooms(ids: Types.ObjectId[]): Promise<HotelBookingRecord[]> { if (!ids.length) {
    return [];
  } return this.hotelBookingModel.find({ 'rooms.roomId': { $in: ids }, status: { $in: [BookingStatus.CONFIRMED, BookingStatus.PENDING_PAYMENT] } }).exec() as Promise<HotelBookingRecord[]>; }
  private bookingOverlappingRoom(id: Types.ObjectId, period: DateRange, bookings: HotelBookingRecord[]) { return bookings.find((booking) => booking.rooms.some((room) => room.roomId.toString() === id.toString()) && this.rangesOverlap(this.bookingRange(booking), period)); }
  private bookingRange(booking: HotelBooking): DateRange { const startDate = new Date(booking.startDate); startDate.setUTCHours(0, 0, 0, 0); const endDate = new Date(startDate); endDate.setUTCDate(endDate.getUTCDate() + booking.nightsCount); return { startDate, endDate }; }
  private async assertNoProtectedReservations(id: Types.ObjectId, action: string) { if ((await this.protectedBookingsForRooms([id])).length) {
    throw new ConflictException(`Cannot ${action} a room with a Confirmed or Pending Payment reservation.`);
  } }
  private async assertNoProtectedReservationsOverlapping(id: Types.ObjectId, range: DateRange, action: string) { if (this.bookingOverlappingRoom(id, range, await this.protectedBookingsForRooms([id]))) {
    throw new ConflictException(`Cannot ${action} dates with a Confirmed or Pending Payment reservation.`);
  } }
  private async assertProtectedReservationsRemainBookable(id: Types.ObjectId, availability: DateRange[]) { const bookings = await this.protectedBookingsForRooms([id]); if (bookings.some((booking) => !availability.some((range) => this.rangeContains(range, this.bookingRange(booking))))) {
    throw new ConflictException('Availability cannot be removed for a Confirmed or Pending Payment reservation.');
  } }
  private timeToMinutes(value: string, field: string) { const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value); if (!match) {
    throw new BadRequestException(`${field} must use HH:mm (24-hour) format.`);
  } return Number(match[1]) * 60 + Number(match[2]); }
  private minutesToTime(value: number) { return `${Math.floor(value / 60).toString().padStart(2, '0')}:${(value % 60).toString().padStart(2, '0')}`; }
}

function isDuplicateKeyError(error: unknown): boolean { return typeof error === 'object' && error !== null && 'code' in error && (error as ErrorWithCode).code === 11000; }
