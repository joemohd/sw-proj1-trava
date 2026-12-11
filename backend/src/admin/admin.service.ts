import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { type ClientSession, type Connection, isValidObjectId, type Model, Types } from 'mongoose';
import {
  clearedLoginAttempts,
  duplicateKeyMessage,
  hashPassword,
  isDuplicateKeyError,
  MESSAGES,
  normalizeEmail,
  normalizeUsername,
} from '../auth/auth.helper.js';
import type { AuthenticatedUser, UserRecord } from '../auth/auth.types.js';
import { MessageResponseDto } from '../auth/dto/auth-response.dto.js';
import { MailService } from '../auth/mail.service.js';
import { RefreshToken } from '../auth/schemas/refresh-token.schema.js';
import { AdminAction, AuditLog, AuditTargetType } from '../database/schemas/audit-log.schema.js';
import { Country } from '../database/schemas/country.schema.js';
import { BookingStatus, FlightBooking, HotelBooking } from '../database/schemas/expense.schema.js';
import { Flight } from '../database/schemas/flight.schema.js';
import { PasswordResetToken } from '../database/schemas/password-reset-token.schema.js';
import { Airline, Hotel, Provider, ProviderStatus, Room } from '../database/schemas/provider.schema.js';
import { User, UserActivityStatus, UserRole } from '../database/schemas/user.schema.js';
import { NotificationType } from '../database/schemas/notification.schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { isReferenceVisible } from '../flight-bookings/booking-rules.js';
import { ADMIN_PAGE_SIZE } from './admin-moderation.service.js';
import {
  AccountsPageDto,
  AdminAccountDto,
  AdminProviderStatusResponseDto,
  AdminProviderType,
  AdminReasonDto,
  CreateModeratorDto,
  ListAccountsQueryDto,
} from './dto/admin-accounts.dto.js';
import {
  AdminBookingItemDto,
  AdminBookingsPageDto,
  AdminBookingType,
  ListAdminBookingsQueryDto,
} from './dto/admin-bookings.dto.js';
import { ResetUserPasswordDto } from './dto/reset-user-password.dto.js';
import {
  AdminProviderItemDto,
  AdminProvidersPageDto,
  ListAdminProvidersQueryDto,
} from './dto/admin-providers.dto.js';
import {
  AdminAnalyticsQueryDto,
  AdminAnalyticsResponseDto,
  ProviderAnalyticsRowDto,
} from './dto/admin-analytics.dto.js';

interface AccountRecord extends UserRecord {
  createdAt?: Date;
}

interface ProviderRecord extends Provider {
  _id: Types.ObjectId;
}

interface AirlineRecord extends Airline {
  _id: Types.ObjectId;
  createdAt?: Date;
}

interface HotelRecord extends Hotel {
  _id: Types.ObjectId;
  createdAt?: Date;
}

interface FlightBookingRecord extends FlightBooking {
  _id: Types.ObjectId;
  createdAt?: Date;
}

interface HotelBookingRecord extends HotelBooking {
  _id: Types.ObjectId;
  createdAt?: Date;
}

interface FlightSummaryRecord extends Pick<Flight, 'airlineId' | 'departure' | 'arrival'> {
  _id: Types.ObjectId;
}

interface AirlineSummaryRecord extends Pick<Airline, 'name'> {
  _id: Types.ObjectId;
}

interface HotelSummaryRecord extends Pick<Hotel, 'name'> {
  _id: Types.ObjectId;
}

interface RoomSummaryRecord extends Pick<Room, 'hotelId'> {
  _id: Types.ObjectId;
}

interface AdminUserSummary {
  _id: Types.ObjectId;
  fullName: string;
  emailAddress: string;
}

interface ModeratorContactSummary {
  fullName: string;
  emailAddress: string;
}

interface ObjectIdRecord {
  _id: Types.ObjectId;
}

interface ProviderModeratorRef {
  _id: Types.ObjectId;
  moderatorId: Types.ObjectId;
}

interface AirlineAnalyticsRecord {
  _id: Types.ObjectId;
  name: string;
  iataCode: string;
}

interface FlightAirlineRef {
  _id: Types.ObjectId;
  airlineId: Types.ObjectId;
}

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class AdminService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(PasswordResetToken.name) private readonly passwordResetTokenModel: Model<PasswordResetToken>,
    @InjectModel(RefreshToken.name) private readonly refreshTokenModel: Model<RefreshToken>,
    @InjectConnection() private readonly connection: Connection,
    @Optional() @InjectModel(AuditLog.name) private readonly auditLogModel?: Model<AuditLog>,
    @Optional() @InjectModel(Provider.name) private readonly providerModel?: Model<Provider>,
    @Optional() @InjectModel(Airline.name) private readonly airlineModel?: Model<Airline>,
    @Optional() @InjectModel(Hotel.name) private readonly hotelModel?: Model<Hotel>,
    @Optional() @InjectModel(Room.name) private readonly roomModel?: Model<Room>,
    @Optional() @InjectModel(Flight.name) private readonly flightModel?: Model<Flight>,
    @Optional() @InjectModel(FlightBooking.name) private readonly flightBookingModel?: Model<FlightBooking>,
    @Optional() @InjectModel(HotelBooking.name) private readonly hotelBookingModel?: Model<HotelBooking>,
    @Optional() @InjectModel(Country.name) private readonly countryModel?: Model<Country>,
    @Optional() private readonly mailService?: MailService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  async resetUserPassword(admin: AuthenticatedUser, userId: string, dto: ResetUserPasswordDto): Promise<MessageResponseDto> {
    this.assertAdmin(admin);
    const passwordHash = await hashPassword(dto.temporaryPassword);

    return this.connection.transaction(async (session) => {
      const target = await this.userModel.findById(userId).session(session).lean<UserRecord>().exec();
      if (!target) {
        throw new NotFoundException('Account not found.');
      }
      if (target.role === UserRole.ADMIN) {
        throw new ForbiddenException('Only user and moderator passwords can be reset.');
      }

      await this.userModel
        .updateOne(
          { _id: target._id },
          {
            $set: { passwordHash, mustChangePassword: true, ...clearedLoginAttempts() },
            $inc: { sessionVersion: 1 },
          },
          { session },
        )
        .exec();
      await this.refreshTokenModel.deleteMany({ userId: target._id }, { session }).exec();
      await this.passwordResetTokenModel.deleteMany({ userId: target._id }, { session }).exec();
      await this.recordAudit(
        {
          adminId: new Types.ObjectId(admin.id),
          action: AdminAction.RESET_PASSWORD,
          targetType: AuditTargetType.USER,
          targetId: target._id,
          reason: null,
          metadata: { targetRole: target.role },
        },
        session,
      );
      return { message: 'Temporary password set. The account must choose a new password at its next login.' };
    });
  }

  async createModerator(admin: AuthenticatedUser, dto: CreateModeratorDto): Promise<AdminAccountDto> {
    this.assertAdmin(admin);
    if (dto.role !== UserRole.HOTEL_MODERATOR && dto.role !== UserRole.AIRLINE_MODERATOR) {
      throw new BadRequestException('role must be either "hotel moderator" or "airline moderator".');
    }

    const emailAddress = normalizeEmail(dto.emailAddress);
    const passwordHash = await hashPassword(dto.temporaryPassword);
    const adminObjectId = new Types.ObjectId(admin.id);

    let createdAccount: AdminAccountDto;
    try {
      createdAccount = await this.connection.transaction(async (session) => {
        const emailTaken = await this.userModel.exists({ emailAddress }).session(session).exec();
        if (emailTaken) {
          throw new ConflictException(MESSAGES.emailTaken);
        }

        const username = await this.resolveModeratorUsername(dto.username, emailAddress, session);
        const countryOfOriginId = await this.resolveCountryId(dto.countryOfOriginId, session);
        let provider: ProviderRecord | null = null;
        if (dto.providerId) {
          provider = await this.validateProviderForRole(dto.providerId, dto.role, session);
        }

        const newUserPayload: Record<string, unknown> = {
          fullName: dto.fullName.trim(),
          emailAddress,
          username,
          passwordHash,
          mustChangePassword: true,
          role: dto.role,
          status: UserActivityStatus.ACTIVE,
          isVerified: true,
          adminId: adminObjectId,
          countryOfOriginId,
        };
        if (dto.phoneNumber) {
          newUserPayload.phoneNumber = dto.phoneNumber;
        }

        const [created] = await this.userModel.create([newUserPayload], { session });
        let rawRecord: unknown = created;
        if (typeof created.toObject === 'function') {
          rawRecord = created.toObject();
        }
        const record = rawRecord as AccountRecord;

        let providerIdStr: string | null = null;
        if (provider) {
          providerIdStr = provider._id.toString();
          let roleModel: Model<Airline> | Model<Hotel> | undefined;
          if (dto.role === UserRole.HOTEL_MODERATOR) {
            roleModel = this.hotelModel;
          } else {
            roleModel = this.airlineModel;
          }
          const providerModel = (roleModel ?? this.providerModel) as Model<Provider> | undefined;
          await providerModel?.updateOne({ _id: provider._id }, { $set: { moderatorId: record._id } }, { session }).exec();
        }

        await this.recordAudit(
          {
            adminId: adminObjectId,
            action: AdminAction.CREATE_MODERATOR,
            targetType: AuditTargetType.USER,
            targetId: record._id,
            reason: null,
            metadata: {
              role: dto.role,
              providerId: providerIdStr,
            },
          },
          session,
        );

        return this.toAdminAccount(record, providerIdStr);
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(duplicateKeyMessage(error));
      }
      throw error;
    }

    await this.mailService?.send({
      to: createdAccount.emailAddress,
      subject: 'Your moderator account has been created',
      text: `Hello ${createdAccount.fullName},\n\nAn administrator has created a ${createdAccount.role} account for you. Please sign in with your temporary password and choose a new password on your first login.`,
      html: `<p>Hello ${createdAccount.fullName},</p><p>An administrator has created a <strong>${createdAccount.role}</strong> account for you. Please sign in with your temporary password and choose a new password on your first login.</p>`,
    });

    return createdAccount;
  }

  async listAccounts(admin: AuthenticatedUser, query: ListAccountsQueryDto): Promise<AccountsPageDto> {
    this.assertAdmin(admin);
    const page = query.page ?? 1;
    const filter: Record<string, unknown> = {};

    if (query.role) {
      filter.role = query.role;
    }
    if (query.status) {
      filter.status = query.status;
    }
    if (query.search) {
      const escaped = escapeRegex(query.search.trim());
      if (escaped) {
        filter.$or = [
          { fullName: { $regex: escaped, $options: 'i' } },
          { emailAddress: { $regex: escaped, $options: 'i' } },
        ];
      }
    }

    const [users, total] = await Promise.all([
      this.userModel
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * ADMIN_PAGE_SIZE)
        .limit(ADMIN_PAGE_SIZE)
        .lean<AccountRecord[]>()
        .exec(),
      this.userModel.countDocuments(filter).exec(),
    ]);

    const providerByModerator = await this.loadProviderIdsForModerators(users);
    const items = users.map((user) =>
      this.toAdminAccount(user, providerByModerator.get(user._id.toString()) ?? null),
    );

    return {
      items,
      page,
      pageSize: ADMIN_PAGE_SIZE,
      total,
      totalPages: Math.ceil(total / ADMIN_PAGE_SIZE),
    };
  }

  async suspendAccount(admin: AuthenticatedUser, userId: string, dto?: AdminReasonDto): Promise<AdminAccountDto> {
    this.assertAdmin(admin);
    if (!isValidObjectId(userId)) {
      throw new NotFoundException('Account not found.');
    }

    const account = await this.connection.transaction(async (session) => {
      const target = await this.userModel.findById(userId).session(session).lean<AccountRecord>().exec();
      if (!target) {
        throw new NotFoundException('Account not found.');
      }
      if (target.role === UserRole.ADMIN) {
        throw new ForbiddenException('Administrator accounts cannot be suspended.');
      }
      if (target.status === UserActivityStatus.SUSPENDED) {
        throw new ConflictException('Account is already suspended.');
      }
      if (target.status === UserActivityStatus.INACTIVE) {
        throw new ConflictException('Deactivated accounts cannot be suspended.');
      }

      await this.userModel
        .updateOne(
          { _id: target._id },
          {
            $set: { status: UserActivityStatus.SUSPENDED },
            $inc: { sessionVersion: 1 },
          },
          { session },
        )
        .exec();
      await this.refreshTokenModel.deleteMany({ userId: target._id }, { session }).exec();
      await this.passwordResetTokenModel.deleteMany({ userId: target._id }, { session }).exec();

      await this.recordAudit(
        {
          adminId: new Types.ObjectId(admin.id),
          action: AdminAction.SUSPEND_USER,
          targetType: AuditTargetType.USER,
          targetId: target._id,
          reason: dto?.reason ?? null,
          metadata: {
            targetRole: target.role,
            previousStatus: target.status,
            newStatus: UserActivityStatus.SUSPENDED,
          },
        },
        session,
      );

      const providerByModerator = await this.loadProviderIdsForModerators([target], session);
      return this.toAdminAccount(
        target,
        providerByModerator.get(target._id.toString()) ?? null,
        'Account has been suspended.',
        UserActivityStatus.SUSPENDED,
      );
    });

    let reasonSuffix = '';
    if (dto?.reason) {
      reasonSuffix = ` Reason: ${dto.reason}`;
    }
    if (this.notificationsService) {
      await this.notificationsService.create({
        userId: account.id,
        type: NotificationType.ACCOUNT_SUSPENDED,
        title: 'Your account has been suspended',
        message: `Hello ${account.fullName}, your account has been suspended by an administrator.${reasonSuffix}`,
        email: account.emailAddress,
        metadata: { reason: dto?.reason ?? null },
      });
    } else {
      await this.mailService?.send({
        to: account.emailAddress,
        subject: 'Your account has been suspended',
        text: `Hello ${account.fullName},\n\nYour account has been suspended by an administrator.${reasonSuffix}`,
        html: `<p>Hello ${account.fullName},</p><p>Your account has been suspended by an administrator.${reasonSuffix}</p>`,
      });
    }

    return account;
  }

  async reactivateAccount(admin: AuthenticatedUser, userId: string, dto?: AdminReasonDto): Promise<AdminAccountDto> {
    this.assertAdmin(admin);
    if (!isValidObjectId(userId)) {
      throw new NotFoundException('Account not found.');
    }

    const account = await this.connection.transaction(async (session) => {
      const target = await this.userModel.findById(userId).session(session).lean<AccountRecord>().exec();
      if (!target) {
        throw new NotFoundException('Account not found.');
      }
      if (target.role === UserRole.ADMIN) {
        throw new ForbiddenException('Administrator accounts cannot be modified.');
      }
      if (target.status === UserActivityStatus.ACTIVE) {
        throw new ConflictException('Account is already active.');
      }
      if (target.status === UserActivityStatus.INACTIVE) {
        throw new ConflictException('Self-deactivated accounts cannot be reactivated.');
      }

      await this.userModel
        .updateOne(
          { _id: target._id },
          {
            $set: { status: UserActivityStatus.ACTIVE, ...clearedLoginAttempts() },
          },
          { session },
        )
        .exec();

      await this.recordAudit(
        {
          adminId: new Types.ObjectId(admin.id),
          action: AdminAction.REACTIVATE_USER,
          targetType: AuditTargetType.USER,
          targetId: target._id,
          reason: dto?.reason ?? null,
          metadata: {
            targetRole: target.role,
            previousStatus: target.status,
            newStatus: UserActivityStatus.ACTIVE,
          },
        },
        session,
      );

      const providerByModerator = await this.loadProviderIdsForModerators([target], session);
      return this.toAdminAccount(
        target,
        providerByModerator.get(target._id.toString()) ?? null,
        'Account has been reactivated.',
        UserActivityStatus.ACTIVE,
      );
    });

    if (this.notificationsService) {
      await this.notificationsService.create({
        userId: account.id,
        type: NotificationType.ACCOUNT_REACTIVATED,
        title: 'Your account has been reactivated',
        message: `Hello ${account.fullName}, your account has been reactivated by an administrator. You may now sign in again.`,
        email: account.emailAddress,
        metadata: { reason: dto?.reason ?? null },
      });
    } else {
      await this.mailService?.send({
        to: account.emailAddress,
        subject: 'Your account has been reactivated',
        text: `Hello ${account.fullName},\n\nYour account has been reactivated by an administrator. You may now sign in again.`,
        html: `<p>Hello ${account.fullName},</p><p>Your account has been reactivated by an administrator. You may now sign in again.</p>`,
      });
    }

    return account;
  }

  async deactivateProvider(
    admin: AuthenticatedUser,
    type: AdminProviderType,
    providerId: string,
    dto?: AdminReasonDto,
  ): Promise<AdminProviderStatusResponseDto> {
    return this.changeProviderStatus(admin, type, providerId, ProviderStatus.DEACTIVATED, dto);
  }

  async reactivateProvider(
    admin: AuthenticatedUser,
    type: AdminProviderType,
    providerId: string,
    dto?: AdminReasonDto,
  ): Promise<AdminProviderStatusResponseDto> {
    return this.changeProviderStatus(admin, type, providerId, ProviderStatus.ACTIVE, dto);
  }

  async listBookings(admin: AuthenticatedUser, query: ListAdminBookingsQueryDto): Promise<AdminBookingsPageDto> {
    this.assertAdmin(admin);
    const page = query.page ?? 1;

    let fromDate: Date | undefined;
    if (query.from) {
      fromDate = parseDateBound(query.from, 'from', false);
    }
    let toDate: Date | undefined;
    if (query.to) {
      toDate = parseDateBound(query.to, 'to', true);
    }
    if (fromDate && toDate && fromDate > toDate) {
      throw new BadRequestException('from cannot be after to.');
    }

    const baseFilter: Record<string, unknown> = {};
    if (query.status) {
      baseFilter.status = query.status;
    }

    const includeFlights = !query.type || query.type === AdminBookingType.FLIGHT;
    const includeHotels = !query.type || query.type === AdminBookingType.HOTEL;

    let flightBookingsPromise: Promise<FlightBookingRecord[]>;
    if (includeFlights && this.flightBookingModel) {
      flightBookingsPromise = this.flightBookingModel
        .find(baseFilter)
        .sort({ createdAt: -1, _id: -1 })
        .lean<FlightBookingRecord[]>()
        .exec();
    } else {
      flightBookingsPromise = Promise.resolve([] as FlightBookingRecord[]);
    }

    let hotelBookingsPromise: Promise<HotelBookingRecord[]>;
    if (includeHotels && this.hotelBookingModel) {
      hotelBookingsPromise = this.hotelBookingModel
        .find(baseFilter)
        .sort({ createdAt: -1, _id: -1 })
        .lean<HotelBookingRecord[]>()
        .exec();
    } else {
      hotelBookingsPromise = Promise.resolve([] as HotelBookingRecord[]);
    }

    const [flightBookings, hotelBookings] = await Promise.all([flightBookingsPromise, hotelBookingsPromise]);

    const userIds = [
      ...new Set([
        ...flightBookings.map((booking) => booking.userId.toString()),
        ...hotelBookings.map((booking) => booking.userId.toString()),
      ]),
    ].map((id) => new Types.ObjectId(id));

    const flightIds = [
      ...new Set(flightBookings.flatMap((booking) => (booking.segments ?? []).map((segment) => segment.flightId.toString()))),
    ].map((id) => new Types.ObjectId(id));

    const roomIds = [
      ...new Set(hotelBookings.flatMap((booking) => (booking.rooms ?? []).map((room) => room.roomId.toString()))),
    ].map((id) => new Types.ObjectId(id));

    let usersPromise: Promise<AdminUserSummary[]>;
    if (userIds.length) {
      usersPromise = this.userModel
        .find({ _id: { $in: userIds } })
        .select('fullName emailAddress')
        .lean<AdminUserSummary[]>()
        .exec();
    } else {
      usersPromise = Promise.resolve([]);
    }

    let flightsPromise: Promise<FlightSummaryRecord[]>;
    if (flightIds.length && this.flightModel) {
      flightsPromise = this.flightModel
        .find({ _id: { $in: flightIds } })
        .select('airlineId departure arrival')
        .lean<FlightSummaryRecord[]>()
        .exec();
    } else {
      flightsPromise = Promise.resolve([] as FlightSummaryRecord[]);
    }

    let roomsPromise: Promise<RoomSummaryRecord[]>;
    if (roomIds.length && this.roomModel) {
      roomsPromise = this.roomModel
        .find({ _id: { $in: roomIds } })
        .select('hotelId')
        .lean<RoomSummaryRecord[]>()
        .exec();
    } else {
      roomsPromise = Promise.resolve([] as RoomSummaryRecord[]);
    }

    const [users, flights, rooms] = await Promise.all([usersPromise, flightsPromise, roomsPromise]);

    const airlineIds = [...new Set(flights.map((flight) => flight.airlineId.toString()))].map((id) => new Types.ObjectId(id));
    const hotelIds = [...new Set(rooms.map((room) => room.hotelId.toString()))].map((id) => new Types.ObjectId(id));

    let airlinesPromise: Promise<AirlineSummaryRecord[]>;
    if (airlineIds.length && this.airlineModel) {
      airlinesPromise = this.airlineModel
        .find({ _id: { $in: airlineIds } })
        .select('name')
        .lean<AirlineSummaryRecord[]>()
        .exec();
    } else {
      airlinesPromise = Promise.resolve([] as AirlineSummaryRecord[]);
    }

    let hotelsPromise: Promise<HotelSummaryRecord[]>;
    if (hotelIds.length && this.hotelModel) {
      hotelsPromise = this.hotelModel
        .find({ _id: { $in: hotelIds } })
        .select('name')
        .lean<HotelSummaryRecord[]>()
        .exec();
    } else {
      hotelsPromise = Promise.resolve([] as HotelSummaryRecord[]);
    }

    const [airlines, hotels] = await Promise.all([airlinesPromise, hotelsPromise]);

    const userMap = new Map(
      users.map((user) => [
        user._id.toString(),
        { id: user._id.toString(), fullName: user.fullName, emailAddress: user.emailAddress },
      ]),
    );
    const flightMap = new Map(flights.map((flight) => [flight._id.toString(), flight]));
    const airlineMap = new Map(airlines.map((airline) => [airline._id.toString(), airline]));
    const roomMap = new Map(rooms.map((room) => [room._id.toString(), room]));
    const hotelMap = new Map(hotels.map((hotel) => [hotel._id.toString(), hotel]));

    const mappedFlights: AdminBookingItemDto[] = flightBookings.map((booking) => {
      const firstSegment = booking.segments?.[0];
      const lastSegment = booking.segments?.[booking.segments.length - 1];
      let outboundFlight: FlightSummaryRecord | undefined;
      if (firstSegment) {
        outboundFlight = flightMap.get(firstSegment.flightId.toString());
      }
      let finalFlight: FlightSummaryRecord | undefined;
      if (lastSegment) {
        finalFlight = flightMap.get(lastSegment.flightId.toString());
      }
      let airline: AirlineSummaryRecord | undefined;
      if (outboundFlight) {
        airline = airlineMap.get(outboundFlight.airlineId.toString());
      }
      const createdAt = booking.createdAt ?? booking._id.getTimestamp();

      let reference: string | null = null;
      if (isReferenceVisible(booking.status)) {
        reference = booking.reference;
      }

      let provider: AdminBookingItemDto['provider'] = null;
      if (airline) {
        provider = { id: airline._id.toString(), type: AdminProviderType.AIRLINE, name: airline.name };
      }

      return {
        id: booking._id.toString(),
        type: AdminBookingType.FLIGHT,
        reference,
        userId: booking.userId.toString(),
        user: userMap.get(booking.userId.toString()) ?? null,
        provider,
        dates: {
          startDate: outboundFlight?.departure?.timestamp ?? null,
          endDate: finalFlight?.arrival?.timestamp ?? outboundFlight?.arrival?.timestamp ?? null,
        },
        amount: booking.cost ?? (booking.fareTotal ?? 0) + (booking.baggageFee ?? 0),
        status: booking.status,
        createdAt,
      };
    });

    const mappedHotels: AdminBookingItemDto[] = hotelBookings.map((booking) => {
      const firstRoomId = booking.rooms?.[0]?.roomId;
      let room: RoomSummaryRecord | undefined;
      if (firstRoomId) {
        room = roomMap.get(firstRoomId.toString());
      }
      let hotel: HotelSummaryRecord | undefined;
      if (room) {
        hotel = hotelMap.get(room.hotelId.toString());
      }
      let startDate: Date | null = null;
      if (booking.startDate) {
        startDate = new Date(booking.startDate);
      }
      let endDate: Date | null = null;
      if (startDate) {
        endDate = new Date(startDate.getTime() + (booking.nightsCount ?? 1) * DAY_MS);
      }
      const createdAt = booking.createdAt ?? booking._id.getTimestamp();

      let provider: AdminBookingItemDto['provider'] = null;
      if (hotel) {
        provider = { id: hotel._id.toString(), type: AdminProviderType.HOTEL, name: hotel.name };
      }

      return {
        id: booking._id.toString(),
        type: AdminBookingType.HOTEL,
        reference: booking._id.toString(),
        userId: booking.userId.toString(),
        user: userMap.get(booking.userId.toString()) ?? null,
        provider,
        dates: { startDate, endDate },
        amount: booking.cost ?? 0,
        status: booking.status,
        createdAt,
      };
    });

    const allItems = [...mappedFlights, ...mappedHotels]
      .filter((item) => matchesDateRange(item, fromDate, toDate))
      .sort((a, b) => {
        const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        if (diff !== 0) {
          return diff;
        }
        return b.id.localeCompare(a.id);
      });

    const total = allItems.length;
    const start = (page - 1) * ADMIN_PAGE_SIZE;
    const items = allItems.slice(start, start + ADMIN_PAGE_SIZE);

    return {
      items,
      page,
      pageSize: ADMIN_PAGE_SIZE,
      total,
      totalPages: Math.ceil(total / ADMIN_PAGE_SIZE),
    };
  }

  private async changeProviderStatus(
    admin: AuthenticatedUser,
    type: AdminProviderType,
    providerId: string,
    targetStatus: ProviderStatus,
    dto?: AdminReasonDto,
  ): Promise<AdminProviderStatusResponseDto> {
    this.assertAdmin(admin);
    let label: string;
    if (type === AdminProviderType.AIRLINE) {
      label = 'Airline';
    } else {
      label = 'Hotel';
    }
    if (!isValidObjectId(providerId)) {
      throw new NotFoundException(`${label} not found.`);
    }

    let typedModel: Model<Airline> | Model<Hotel> | undefined;
    if (type === AdminProviderType.AIRLINE) {
      typedModel = this.airlineModel;
    } else {
      typedModel = this.hotelModel;
    }
    const model = (typedModel ?? this.providerModel) as Model<Provider> | undefined;
    if (!model) {
      throw new NotFoundException(`${label} not found.`);
    }

    const result = await this.connection.transaction(async (session) => {
      const provider = await model.findById(providerId).session(session).lean<ProviderRecord>().exec();
      if (!provider || (provider.providerType && provider.providerType !== type)) {
        throw new NotFoundException(`${label} not found.`);
      }

      if (provider.status === targetStatus) {
        let stateLabel: string;
        if (targetStatus === ProviderStatus.DEACTIVATED) {
          stateLabel = 'deactivated';
        } else {
          stateLabel = 'active';
        }
        throw new ConflictException(`This ${type} is already ${stateLabel}.`);
      }

      await model.updateOne({ _id: provider._id }, { $set: { status: targetStatus } }, { session }).exec();

      let action: AdminAction;
      let verb: string;
      if (targetStatus === ProviderStatus.DEACTIVATED) {
        action = AdminAction.DEACTIVATE_PROVIDER;
        verb = 'deactivated';
      } else {
        action = AdminAction.REACTIVATE_PROVIDER;
        verb = 'reactivated';
      }

      let targetType: AuditTargetType;
      if (type === AdminProviderType.AIRLINE) {
        targetType = AuditTargetType.AIRLINE;
      } else {
        targetType = AuditTargetType.HOTEL;
      }

      await this.recordAudit(
        {
          adminId: new Types.ObjectId(admin.id),
          action,
          targetType,
          targetId: provider._id,
          reason: dto?.reason ?? null,
          metadata: {
            providerName: provider.name,
            moderatorId: provider.moderatorId.toString(),
            previousStatus: provider.status,
            newStatus: targetStatus,
          },
        },
        session,
      );

      const moderator = await this.userModel
        .findById(provider.moderatorId)
        .select('fullName emailAddress')
        .session(session)
        .lean<ModeratorContactSummary>()
        .exec();

      return {
        response: {
          id: provider._id.toString(),
          type,
          name: provider.name,
          status: targetStatus,
          moderatorId: provider.moderatorId.toString(),
          message: `${label} has been ${verb}.`,
        },
        moderator,
      };
    });

    if (result.moderator) {
      let verb: string;
      let notificationType: NotificationType;
      if (targetStatus === ProviderStatus.DEACTIVATED) {
        verb = 'deactivated';
        notificationType = NotificationType.PROVIDER_DEACTIVATED;
      } else {
        verb = 'reactivated';
        notificationType = NotificationType.PROVIDER_REACTIVATED;
      }
      let reasonSuffix = '';
      if (dto?.reason) {
        reasonSuffix = ` Reason: ${dto.reason}`;
      }
      if (this.notificationsService) {
        await this.notificationsService.create({
          userId: result.response.moderatorId,
          type: notificationType,
          title: `Your ${type} "${result.response.name}" has been ${verb}`,
          message: `Hello ${result.moderator.fullName}, your ${type} "${result.response.name}" has been ${verb} by an administrator.${reasonSuffix}`,
          email: result.moderator.emailAddress,
          metadata: {
            providerType: type,
            providerId: result.response.id,
            providerName: result.response.name,
            reason: dto?.reason ?? null,
          },
        });
      } else {
        await this.mailService?.send({
          to: result.moderator.emailAddress,
          subject: `Your ${type} "${result.response.name}" has been ${verb}`,
          text: `Hello ${result.moderator.fullName},\n\nYour ${type} "${result.response.name}" has been ${verb} by an administrator.${reasonSuffix}`,
          html: `<p>Hello ${result.moderator.fullName},</p><p>Your ${type} <strong>${result.response.name}</strong> has been ${verb} by an administrator.${reasonSuffix}</p>`,
        });
      }
    }

    return result.response;
  }

  private assertAdmin(admin: AuthenticatedUser): void {
    if (admin.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Administrator access is required.');
    }
  }

  private async resolveModeratorUsername(
    requested: string | undefined,
    emailAddress: string,
    session: ClientSession,
  ): Promise<string> {
    if (requested) {
      const normalized = normalizeUsername(requested);
      const taken = await this.userModel.exists({ username: normalized }).session(session).exec();
      if (taken) {
        throw new ConflictException(MESSAGES.usernameTaken);
      }
      return normalized;
    }

    const baseRaw = emailAddress.split('@')[0]?.toLowerCase().replace(/[^a-z0-9._]/g, '') ?? '';
    let baseCandidate = baseRaw;
    if (baseRaw.length < 3) {
      baseCandidate = `${baseRaw}mod`;
    }
    const base = baseCandidate.slice(0, 22);
    const baseTaken = await this.userModel.exists({ username: base }).session(session).exec();
    if (!baseTaken) {
      return base;
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = `${base}.${randomBytes(3).toString('hex')}`.slice(0, 30);
      const taken = await this.userModel.exists({ username: candidate }).session(session).exec();
      if (!taken) {
        return candidate;
      }
    }
    return `mod.${randomBytes(4).toString('hex')}`;
  }

  private async resolveCountryId(countryId: string | undefined, session: ClientSession): Promise<Types.ObjectId> {
    if (countryId) {
      if (this.countryModel) {
        const exists = await this.countryModel.exists({ _id: countryId }).session(session).exec();
        if (!exists) {
          throw new BadRequestException(MESSAGES.unknownCountry);
        }
      }
      return new Types.ObjectId(countryId);
    }

    if (this.countryModel) {
      const firstCountry = await this.countryModel
        .findOne()
        .select('_id')
        .session(session)
        .lean<ObjectIdRecord>()
        .exec();
      if (firstCountry) {
        return firstCountry._id;
      }
    }
    return new Types.ObjectId();
  }

  private async validateProviderForRole(
    providerId: string,
    role: UserRole.HOTEL_MODERATOR | UserRole.AIRLINE_MODERATOR,
    session: ClientSession,
  ): Promise<ProviderRecord> {
    const isHotelRole = role === UserRole.HOTEL_MODERATOR;
    let primaryModel: Model<Provider> | undefined;
    let oppositeModel: Model<Provider> | undefined;
    let notFoundMessage: string;
    let mismatchMessage: string;
    let expectedType: string;
    if (isHotelRole) {
      primaryModel = this.hotelModel as Model<Provider> | undefined;
      oppositeModel = this.airlineModel as Model<Provider> | undefined;
      notFoundMessage = 'Hotel not found.';
      mismatchMessage = 'providerId must refer to a hotel for a hotel moderator.';
      expectedType = 'hotel';
    } else {
      primaryModel = this.airlineModel as Model<Provider> | undefined;
      oppositeModel = this.hotelModel as Model<Provider> | undefined;
      notFoundMessage = 'Airline not found.';
      mismatchMessage = 'providerId must refer to an airline for an airline moderator.';
      expectedType = 'airline';
    }

    if (primaryModel) {
      const found = await primaryModel.findById(providerId).session(session).lean<ProviderRecord>().exec();
      if (found) {
        return found;
      }
      if (oppositeModel) {
        const oppositeExists = await oppositeModel.exists({ _id: new Types.ObjectId(providerId) }).session(session).exec();
        if (oppositeExists) {
          throw new BadRequestException(mismatchMessage);
        }
      }
      throw new NotFoundException(notFoundMessage);
    }

    if (this.providerModel) {
      const found = await this.providerModel.findById(providerId).session(session).lean<ProviderRecord>().exec();
      if (!found) {
        throw new NotFoundException(notFoundMessage);
      }
      if (found.providerType && found.providerType !== expectedType) {
        throw new BadRequestException(`providerId must refer to a ${expectedType} for a ${role}.`);
      }
      return found;
    }

    return { _id: new Types.ObjectId(providerId) } as ProviderRecord;
  }

  private async loadProviderIdsForModerators(
    users: AccountRecord[],
    session?: ClientSession,
  ): Promise<Map<string, string>> {
    const moderatorIds = users
      .filter((user) => user.role === UserRole.HOTEL_MODERATOR || user.role === UserRole.AIRLINE_MODERATOR)
      .map((user) => user._id);
    const map = new Map<string, string>();
    if (!moderatorIds.length) {
      return map;
    }

    if (this.providerModel) {
      const query = this.providerModel
        .find({ moderatorId: { $in: moderatorIds } })
        .select('_id moderatorId');
      if (session) {
        query.session(session);
      }
      const providers = await query.lean<ProviderModeratorRef[]>().exec();
      for (const provider of providers) {
        map.set(provider.moderatorId.toString(), provider._id.toString());
      }
      return map;
    }

    const queries: Promise<ProviderModeratorRef[]>[] = [];
    for (const model of [this.hotelModel, this.airlineModel] as (Model<Provider> | undefined)[]) {
      if (!model) {
        continue;
      }
      const q = model.find({ moderatorId: { $in: moderatorIds } }).select('_id moderatorId');
      if (session) {
        q.session(session);
      }
      queries.push(q.lean<ProviderModeratorRef[]>().exec());
    }
    const results = await Promise.all(queries);
    for (const list of results) {
      for (const provider of list) {
        map.set(provider.moderatorId.toString(), provider._id.toString());
      }
    }
    return map;
  }

  private toAdminAccount(
    record: AccountRecord,
    providerId: string | null,
    message?: string,
    statusOverride?: UserActivityStatus,
  ): AdminAccountDto {
    const dto: AdminAccountDto = {
      id: record._id.toString(),
      fullName: record.fullName,
      emailAddress: record.emailAddress,
      username: record.username,
      role: record.role,
      status: statusOverride ?? record.status,
      isVerified: Boolean(record.isVerified),
      mustChangePassword: Boolean(record.mustChangePassword),
      providerId,
      createdAt: record.createdAt ?? record._id.getTimestamp(),
    };
    if (message) {
      dto.message = message;
    }
    return dto;
  }

  async listProviders(admin: AuthenticatedUser, query: ListAdminProvidersQueryDto): Promise<AdminProvidersPageDto> {
    this.assertAdmin(admin);
    const page = query.page ?? 1;
    const pageSize = ADMIN_PAGE_SIZE;
    let searchRegex: RegExp | null = null;
    if (query.search) {
      searchRegex = new RegExp(escapeRegex(query.search), 'i');
    }

    const airlineFilter: Record<string, unknown> = {};
    const hotelFilter: Record<string, unknown> = {};
    if (query.status) {
      airlineFilter.status = query.status;
      hotelFilter.status = query.status;
    }
    if (searchRegex) {
      airlineFilter.$or = [{ name: searchRegex }, { iataCode: searchRegex }];
      hotelFilter.$or = [{ name: searchRegex }, { address: searchRegex }];
    }

    const items: AdminProviderItemDto[] = [];

    const wantAirlines = !query.type || query.type === AdminProviderType.AIRLINE;
    const wantHotels = !query.type || query.type === AdminProviderType.HOTEL;

    let airlinesPromise: Promise<AirlineRecord[]>;
    if (wantAirlines && this.airlineModel) {
      airlinesPromise = this.airlineModel.find(airlineFilter).lean<AirlineRecord[]>().exec();
    } else {
      airlinesPromise = Promise.resolve([]);
    }

    let hotelsPromise: Promise<HotelRecord[]>;
    if (wantHotels && this.hotelModel) {
      hotelsPromise = this.hotelModel.find(hotelFilter).lean<HotelRecord[]>().exec();
    } else {
      hotelsPromise = Promise.resolve([]);
    }

    const [airlines, hotels] = await Promise.all([airlinesPromise, hotelsPromise]);

    const moderatorIds = [
      ...new Set([
        ...airlines.map((a) => a.moderatorId?.toString()).filter((id): id is string => Boolean(id)),
        ...hotels.map((h) => h.moderatorId?.toString()).filter((id): id is string => Boolean(id)),
      ]),
    ].map((id) => new Types.ObjectId(id));

    let moderators: AdminUserSummary[] = [];
    if (moderatorIds.length) {
      moderators = await this.userModel
        .find({ _id: { $in: moderatorIds } })
        .select('fullName emailAddress')
        .lean<AdminUserSummary[]>()
        .exec();
    }
    const modMap = new Map(
      moderators.map((m) => [
        m._id.toString(),
        { id: m._id.toString(), fullName: m.fullName, emailAddress: m.emailAddress },
      ]),
    );

    for (const airline of airlines) {
      const modId = airline.moderatorId?.toString() ?? '';
      items.push({
        id: airline._id.toString(),
        type: AdminProviderType.AIRLINE,
        name: airline.name,
        status: airline.status,
        moderatorId: modId,
        moderator: modMap.get(modId) ?? null,
        iataCode: airline.iataCode,
        logoUrl: airline.logoUrl,
        createdAt: airline.createdAt ?? airline._id.getTimestamp(),
      });
    }

    for (const hotel of hotels) {
      const modId = hotel.moderatorId?.toString() ?? '';
      items.push({
        id: hotel._id.toString(),
        type: AdminProviderType.HOTEL,
        name: hotel.name,
        status: hotel.status,
        moderatorId: modId,
        moderator: modMap.get(modId) ?? null,
        address: hotel.address,
        starClass: hotel.starClass,
        cityId: hotel.cityId?.toString(),
        averageRating: hotel.averageRating,
        createdAt: hotel.createdAt ?? hotel._id.getTimestamp(),
      });
    }

    items.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const paged = items.slice((page - 1) * pageSize, page * pageSize);

    return { items: paged, page, pageSize, total, totalPages };
  }

  async getAnalytics(admin: AuthenticatedUser, query: AdminAnalyticsQueryDto): Promise<AdminAnalyticsResponseDto> {
    this.assertAdmin(admin);
    let fromDate: Date | undefined;
    if (query.from) {
      fromDate = parseDateBound(query.from, 'from', false);
    }
    let toDate: Date | undefined;
    if (query.to) {
      toDate = parseDateBound(query.to, 'to', true);
    }
    if (fromDate && toDate && fromDate > toDate) {
      throw new BadRequestException('from must not be later than to.');
    }

    const paidStatuses = [BookingStatus.CONFIRMED, BookingStatus.COMPLETED];
    const dateFilter: Record<string, unknown> = {};
    if (fromDate || toDate) {
      const createdAtRange: Record<string, Date> = {};
      if (fromDate) {
        createdAtRange.$gte = fromDate;
      }
      if (toDate) {
        createdAtRange.$lte = toDate;
      }
      dateFilter.createdAt = createdAtRange;
    }

    let airlinesPromise: Promise<AirlineAnalyticsRecord[]>;
    if (this.airlineModel) {
      airlinesPromise = this.airlineModel.find().select('name iataCode').lean<AirlineAnalyticsRecord[]>().exec();
    } else {
      airlinesPromise = Promise.resolve([]);
    }

    let hotelsPromise: Promise<HotelSummaryRecord[]>;
    if (this.hotelModel) {
      hotelsPromise = this.hotelModel.find().select('name').lean<HotelSummaryRecord[]>().exec();
    } else {
      hotelsPromise = Promise.resolve([]);
    }

    let flightBookingsPromise: Promise<FlightBookingRecord[]>;
    if (this.flightBookingModel) {
      flightBookingsPromise = this.flightBookingModel
        .find({ status: { $in: paidStatuses }, ...dateFilter })
        .lean<FlightBookingRecord[]>()
        .exec();
    } else {
      flightBookingsPromise = Promise.resolve([]);
    }

    let hotelBookingsPromise: Promise<HotelBookingRecord[]>;
    if (this.hotelBookingModel) {
      hotelBookingsPromise = this.hotelBookingModel
        .find({ status: { $in: paidStatuses }, ...dateFilter })
        .lean<HotelBookingRecord[]>()
        .exec();
    } else {
      hotelBookingsPromise = Promise.resolve([]);
    }

    const [airlines, hotels, flightBookings, hotelBookings] = await Promise.all([
      airlinesPromise,
      hotelsPromise,
      flightBookingsPromise,
      hotelBookingsPromise,
    ]);

    const flightIds = [
      ...new Set(flightBookings.flatMap((b) => (b.segments ?? []).map((seg) => seg.flightId.toString()))),
    ].map((id) => new Types.ObjectId(id));
    let flights: FlightAirlineRef[] = [];
    if (flightIds.length && this.flightModel) {
      flights = await this.flightModel.find({ _id: { $in: flightIds } }).select('airlineId').lean<FlightAirlineRef[]>().exec();
    }
    const airlineIdByFlightId = new Map(flights.map((f) => [f._id.toString(), f.airlineId.toString()]));

    const roomIds = [...new Set(hotelBookings.flatMap((b) => (b.rooms ?? []).map((r) => r.roomId.toString())))].map(
      (id) => new Types.ObjectId(id),
    );
    let rooms: RoomSummaryRecord[] = [];
    if (roomIds.length && this.roomModel) {
      rooms = await this.roomModel.find({ _id: { $in: roomIds } }).select('hotelId').lean<RoomSummaryRecord[]>().exec();
    }
    const hotelIdByRoomId = new Map(rooms.map((r) => [r._id.toString(), r.hotelId.toString()]));

    const airlineStats = new Map<string, ProviderAnalyticsRowDto>(
      airlines.map((a) => [
        a._id.toString(),
        { providerId: a._id.toString(), name: a.name, iataCode: a.iataCode, bookingsCount: 0, revenue: 0 },
      ]),
    );
    const hotelStats = new Map<string, ProviderAnalyticsRowDto>(
      hotels.map((h) => [
        h._id.toString(),
        { providerId: h._id.toString(), name: h.name, bookingsCount: 0, revenue: 0 },
      ]),
    );

    let flightBookingsCount = 0;
    let flightRevenue = 0;
    for (const booking of flightBookings) {
      const amount = booking.cost ?? 0;
      flightBookingsCount += 1;
      flightRevenue += amount;
      const firstFlightId = booking.segments?.[0]?.flightId?.toString();
      let airlineId: string | undefined;
      if (firstFlightId) {
        airlineId = airlineIdByFlightId.get(firstFlightId);
      }
      if (airlineId && airlineStats.has(airlineId)) {
        const row = airlineStats.get(airlineId)!;
        row.bookingsCount += 1;
        row.revenue += amount;
      }
    }

    let hotelBookingsCount = 0;
    let hotelRevenue = 0;
    for (const booking of hotelBookings) {
      const amount = booking.cost ?? 0;
      hotelBookingsCount += 1;
      hotelRevenue += amount;
      const firstRoomId = booking.rooms?.[0]?.roomId?.toString();
      let hotelId: string | undefined;
      if (firstRoomId) {
        hotelId = hotelIdByRoomId.get(firstRoomId);
      }
      if (hotelId && hotelStats.has(hotelId)) {
        const row = hotelStats.get(hotelId)!;
        row.bookingsCount += 1;
        row.revenue += amount;
      }
    }

    return {
      from: query.from ?? null,
      to: query.to ?? null,
      summary: {
        totalBookings: flightBookingsCount + hotelBookingsCount,
        totalRevenue: flightRevenue + hotelRevenue,
        flightBookings: flightBookingsCount,
        flightRevenue,
        hotelBookings: hotelBookingsCount,
        hotelRevenue,
      },
      airlines: [...airlineStats.values()].sort((a, b) => b.revenue - a.revenue || b.bookingsCount - a.bookingsCount),
      hotels: [...hotelStats.values()].sort((a, b) => b.revenue - a.revenue || b.bookingsCount - a.bookingsCount),
    };
  }

  private async recordAudit(entry: AuditLog, session: ClientSession): Promise<void> {
    if (!this.auditLogModel) {
      return;
    }
    await this.auditLogModel.create([entry], { session });
  }
}

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseDateBound(raw: string, fieldName: string, endOfDay: boolean): Date {
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw);
  let isoString = raw;
  if (isDateOnly) {
    let timePart: string;
    if (endOfDay) {
      timePart = '23:59:59.999';
    } else {
      timePart = '00:00:00.000';
    }
    isoString = `${raw}T${timePart}Z`;
  }
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException(`${fieldName} is not a valid date.`);
  }
  if (isDateOnly && parsed.toISOString().slice(0, 10) !== raw) {
    throw new BadRequestException(`${fieldName} is not a valid calendar date.`);
  }
  return parsed;
}

function matchesDateRange(item: AdminBookingItemDto, fromDate?: Date, toDate?: Date): boolean {
  if (!fromDate && !toDate) {
    return true;
  }
  const inRange = (value: Date | null | undefined): boolean => {
    if (!value) {
      return false;
    }
    const time = new Date(value).getTime();
    if (fromDate && time < fromDate.getTime()) {
      return false;
    }
    if (toDate && time > toDate.getTime()) {
      return false;
    }
    return true;
  };
  return inRange(item.dates.startDate) || inRange(item.createdAt);
}
