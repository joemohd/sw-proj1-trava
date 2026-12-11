import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { UploadService } from '../common/upload/upload.service.js';
import {
  ClonebaseItinerary,
  Itinerary,
  ItineraryVisibility,
} from '../database/schemas/itinerary.schema.js';
import type { CreateActivityDto, UpdateActivityDto } from './dto/activity.dto.js';
import type { CreateBudgetDto, UpdateBudgetDto } from './dto/budget.dto.js';
import type { CreateItineraryDto } from './dto/create-itinerary.dto.js';
import type { CreateDayDto, ReorderDaysDto, UpdateDayDto } from './dto/day.dto.js';
import type { ItineraryDetailDto, ItineraryPageDto } from './dto/itinerary-response.dto.js';
import type { CreateTransportCostDto, UpdateTransportCostDto } from './dto/transport-cost.dto.js';
import type { UpdateItineraryDto } from './dto/update-itinerary.dto.js';
import type { LinkBookingDto } from './dto/booking-link.dto.js';
import { BookingStatus } from '../database/schemas/expense.schema.js';
import { ItineraryPresenter } from './itinerary-presenter.service.js';
import { moveItem, toUtcMidnight } from './itinerary-rules.js';
import {
  imageIdFromUrl,
  type ItineraryRecord,
  toObjectIdOr404,
} from './itinerary.types.js';
import { ACTIVITY_MAX_IMAGES, ITINERARY_MAX_DAYS, PAGE_SIZE } from './itineraries.constants.js';

interface ItineraryMutationTarget {
  filter: Record<string, unknown>;
  notFound: string;
}

interface ValidationErrorIssue {
  message: string;
}

interface MongooseValidationError {
  errors: Record<string, ValidationErrorIssue>;
}

@Injectable()
export class ItinerariesService {
  constructor(
    @InjectModel(Itinerary.name) private readonly itineraryModel: Model<Itinerary>,
    @InjectModel(ClonebaseItinerary.name)
    private readonly clonebaseModel: Model<ClonebaseItinerary>,
    private readonly presenter: ItineraryPresenter,
    private readonly uploadService: UploadService,
  ) {}

  async create(userId: string, dto: CreateItineraryDto): Promise<ItineraryDetailDto> {
    await this.presenter.assertCountries(dto.countries);
    const created = await this.itineraryModel
      .create({
        userId: new Types.ObjectId(userId),
        title: dto.title,
        countries: dto.countries,
        startDate: toUtcMidnight(new Date(dto.startDate)),
        visibility: ItineraryVisibility.PRIVATE,
        days: [],
        transportCosts: [],
      })
      .catch(this.rethrowValidation);
    return this.presenter.detail(created.toObject() as unknown as ItineraryRecord);
  }

  async listMine(userId: string, page: number): Promise<ItineraryPageDto> {
    const filter = { userId: new Types.ObjectId(userId) };
    const [items, total] = await Promise.all([
      this.itineraryModel
        .find(filter)
        .select('title countries startDate visibility days._id updatedAt createdAt userId')
        .sort({ updatedAt: -1, _id: -1 })
        .skip((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean<ItineraryRecord[]>()
        .exec(),
      this.itineraryModel.countDocuments(filter).exec(),
    ]);
    return {
      items: items.map((item) => this.presenter.summary(item)),
      page,
      pageSize: PAGE_SIZE,
      total,
      totalPages: Math.ceil(total / PAGE_SIZE),
    };
  }

  async getMine(userId: string, itineraryId: string): Promise<ItineraryDetailDto> {
    return this.presenter.detail(await this.findOwned(userId, itineraryId));
  }

  async findOwned(userId: string, itineraryId: string): Promise<ItineraryRecord> {
    const itinerary = await this.itineraryModel
      .findOne({ _id: toObjectIdOr404(itineraryId, 'Itinerary'), userId: new Types.ObjectId(userId) })
      .lean<ItineraryRecord>()
      .exec();
    if (!itinerary) {
      throw new NotFoundException('Itinerary not found.');
    }
    return itinerary;
  }

  async update(userId: string, itineraryId: string, dto: UpdateItineraryDto): Promise<ItineraryDetailDto> {
    if (dto.countries) {
      await this.presenter.assertCountries(dto.countries);
    }
    return this.mutate(this.ownedFilter(userId, itineraryId), (itinerary) => {
      if (dto.title !== undefined) {
        itinerary.title = dto.title;
      }
      if (dto.countries !== undefined) {
        itinerary.countries = dto.countries;
      }
      if (dto.startDate !== undefined) {
        itinerary.startDate = toUtcMidnight(new Date(dto.startDate));
      }
      if (dto.visibility !== undefined) {
        itinerary.visibility = dto.visibility;
      }
    });
  }

  async remove(userId: string, itineraryId: string): Promise<void> {
    const result = await this.itineraryModel
      .deleteOne(this.ownedFilter(userId, itineraryId).filter)
      .exec();
    if (!result.deletedCount) {
      throw new NotFoundException('Itinerary not found.');
    }
    await this.clonebaseModel
      .deleteMany({ derivedItineraryId: new Types.ObjectId(itineraryId) })
      .exec();
  }

  async addDay(userId: string, itineraryId: string, dto: CreateDayDto): Promise<ItineraryDetailDto> {
    const cityId = new Types.ObjectId(dto.cityId);
    await this.presenter.assertCities([cityId]);
    return this.mutate(this.ownedFilter(userId, itineraryId), (itinerary) => {
      if (itinerary.days.length >= ITINERARY_MAX_DAYS) {
        throw new BadRequestException(`An itinerary can have at most ${ITINERARY_MAX_DAYS} days.`);
      }
      itinerary.days.push({
        _id: new Types.ObjectId(),
        cityId,
        notes: dto.notes ?? '',
        activities: [],
        budgets: [],
        bookingIds: [],
      });
    });
  }

  async updateDay(
    userId: string,
    itineraryId: string,
    dayId: string,
    dto: UpdateDayDto,
  ): Promise<ItineraryDetailDto> {
    if (dto.cityId) {
      await this.presenter.assertCities([new Types.ObjectId(dto.cityId)]);
    }
    return this.mutate(this.ownedFilter(userId, itineraryId), (itinerary) => {
      const day = itinerary.days[this.dayIndex(itinerary, dayId)];
      if (dto.cityId !== undefined) {
        day.cityId = new Types.ObjectId(dto.cityId);
      }
      if (dto.notes !== undefined) {
        day.notes = dto.notes;
      }
    });
  }

  async deleteDay(userId: string, itineraryId: string, dayId: string): Promise<ItineraryDetailDto> {
    return this.mutate(this.ownedFilter(userId, itineraryId), (itinerary) => {
      const index = this.dayIndex(itinerary, dayId);
      const [removed] = itinerary.days.splice(index, 1);
      itinerary.transportCosts = itinerary.transportCosts.filter(
        (cost) => !cost.dayId.equals(removed._id),
      );
    });
  }

  async reorderDays(userId: string, itineraryId: string, dto: ReorderDaysDto): Promise<ItineraryDetailDto> {
    return this.mutate(this.ownedFilter(userId, itineraryId), (itinerary) => {
      const from = this.dayIndex(itinerary, dto.dayId);
      if (dto.newPosition > itinerary.days.length) {
        throw new BadRequestException(`newPosition must be between 1 and ${itinerary.days.length}.`);
      }
      itinerary.days = moveItem(itinerary.days, from, dto.newPosition - 1);
    });
  }

  async addActivity(
    userId: string,
    itineraryId: string,
    dayId: string,
    dto: CreateActivityDto,
  ): Promise<ItineraryDetailDto> {
    this.assertCostHasCurrency(dto.cost, dto.currency);
    if (dto.currency) {
      await this.presenter.assertCurrencies([dto.currency]);
    }
    return this.mutate(this.ownedFilter(userId, itineraryId), (itinerary) => {
      itinerary.days[this.dayIndex(itinerary, dayId)].activities.push({
        _id: new Types.ObjectId(),
        name: dto.name,
        description: dto.description ?? '',
        time: dto.time ?? null,
        cost: dto.cost ?? null,
        currency: dto.currency ?? null,
        imageUrls: [],
      });
    });
  }

  async updateActivity(userId: string, activityId: string, dto: UpdateActivityDto): Promise<ItineraryDetailDto> {
    if (dto.currency) {
      await this.presenter.assertCurrencies([dto.currency]);
    }
    return this.mutate(this.childFilter(userId, 'days.activities._id', activityId, 'Activity'), (itinerary) => {
      const activity = this.findActivity(itinerary, activityId);
      if (dto.name !== undefined) {
        activity.name = dto.name;
      }
      if (dto.description !== undefined) {
        activity.description = dto.description;
      }
      if (dto.time !== undefined) {
        activity.time = dto.time;
      }
      if (dto.cost !== undefined) {
        activity.cost = dto.cost;
      }
      if (dto.currency !== undefined) {
        activity.currency = dto.currency;
      }
      this.assertCostHasCurrency(activity.cost, activity.currency);
    });
  }

  async deleteActivity(userId: string, activityId: string): Promise<ItineraryDetailDto> {
    return this.mutate(this.childFilter(userId, 'days.activities._id', activityId, 'Activity'), (itinerary) => {
      for (const day of itinerary.days) {
        day.activities = day.activities.filter((activity) => !activity._id.equals(activityId));
      }
    });
  }

  async addActivityImage(
    userId: string,
    activityId: string,
    file: Express.Multer.File,
  ): Promise<ItineraryDetailDto> {
    const filter = this.childFilter(userId, 'days.activities._id', activityId, 'Activity');
    const current = await this.itineraryModel.findOne(filter.filter).lean<ItineraryRecord>().exec();
    if (!current) {
      throw new NotFoundException('Activity not found.');
    }
    if (this.findActivity(current, activityId).imageUrls.length >= ACTIVITY_MAX_IMAGES) {
      throw new BadRequestException(`An activity can have at most ${ACTIVITY_MAX_IMAGES} images.`);
    }

    const { url } = await this.uploadService.uploadImage(file);
    return this.mutate(filter, (itinerary) => {
      const activity = this.findActivity(itinerary, activityId);
      if (activity.imageUrls.length >= ACTIVITY_MAX_IMAGES) {
        throw new BadRequestException(`An activity can have at most ${ACTIVITY_MAX_IMAGES} images.`);
      }
      activity.imageUrls.push(url);
    });
  }

  async deleteActivityImage(userId: string, activityId: string, imageId: string): Promise<ItineraryDetailDto> {
    return this.mutate(this.childFilter(userId, 'days.activities._id', activityId, 'Activity'), (itinerary) => {
      const activity = this.findActivity(itinerary, activityId);
      const remaining = activity.imageUrls.filter((url) => imageIdFromUrl(url) !== imageId);
      if (remaining.length === activity.imageUrls.length) {
        throw new NotFoundException('Image not found.');
      }
      activity.imageUrls = remaining;
    });
  }

  async addBudget(
    userId: string,
    itineraryId: string,
    dayId: string,
    dto: CreateBudgetDto,
  ): Promise<ItineraryDetailDto> {
    await this.presenter.assertCurrencies([dto.currency]);
    return this.mutate(this.ownedFilter(userId, itineraryId), (itinerary) => {
      itinerary.days[this.dayIndex(itinerary, dayId)].budgets.push({
        _id: new Types.ObjectId(),
        category: dto.category,
        amount: dto.amount,
        currency: dto.currency,
        note: dto.note ?? '',
      });
    });
  }

  async updateBudget(userId: string, budgetId: string, dto: UpdateBudgetDto): Promise<ItineraryDetailDto> {
    if (dto.currency) {
      await this.presenter.assertCurrencies([dto.currency]);
    }
    return this.mutate(this.childFilter(userId, 'days.budgets._id', budgetId, 'Budget entry'), (itinerary) => {
      const budget = itinerary.days
        .flatMap((day) => day.budgets)
        .find((entry) => entry._id.equals(budgetId));
      if (!budget) {
        throw new NotFoundException('Budget entry not found.');
      }
      if (dto.category !== undefined) {
        budget.category = dto.category;
      }
      if (dto.amount !== undefined) {
        budget.amount = dto.amount;
      }
      if (dto.currency !== undefined) {
        budget.currency = dto.currency;
      }
      if (dto.note !== undefined) {
        budget.note = dto.note;
      }
    });
  }

  async deleteBudget(userId: string, budgetId: string): Promise<ItineraryDetailDto> {
    return this.mutate(this.childFilter(userId, 'days.budgets._id', budgetId, 'Budget entry'), (itinerary) => {
      for (const day of itinerary.days) {
        day.budgets = day.budgets.filter((entry) => !entry._id.equals(budgetId));
      }
    });
  }

  async addTransportCost(
    userId: string,
    itineraryId: string,
    dto: CreateTransportCostDto,
  ): Promise<ItineraryDetailDto> {
    const fromCityId = new Types.ObjectId(dto.fromCityId);
    const toCityId = new Types.ObjectId(dto.toCityId);
    await Promise.all([
      this.presenter.assertCities([fromCityId, toCityId]),
      this.presenter.assertCurrencies([dto.currency]),
    ]);
    return this.mutate(this.ownedFilter(userId, itineraryId), (itinerary) => {
      const day = itinerary.days[this.dayIndex(itinerary, dto.dayId)];
      itinerary.transportCosts.push({
        _id: new Types.ObjectId(),
        mode: dto.mode,
        fromCityId,
        toCityId,
        amount: dto.amount,
        currency: dto.currency,
        dayId: day._id,
      });
    });
  }

  async updateTransportCost(
    userId: string,
    transportId: string,
    dto: UpdateTransportCostDto,
  ): Promise<ItineraryDetailDto> {
    const cityIds = [dto.fromCityId, dto.toCityId]
      .filter((id): id is string => !!id)
      .map((id) => new Types.ObjectId(id));
    if (cityIds.length) {
      await this.presenter.assertCities(cityIds);
    }
    if (dto.currency) {
      await this.presenter.assertCurrencies([dto.currency]);
    }

    return this.mutate(this.childFilter(userId, 'transportCosts._id', transportId, 'Transport cost'), (itinerary) => {
      const cost = itinerary.transportCosts.find((entry) => entry._id.equals(transportId));
      if (!cost) {
        throw new NotFoundException('Transport cost not found.');
      }
      if (dto.mode !== undefined) {
        cost.mode = dto.mode;
      }
      if (dto.fromCityId !== undefined) {
        cost.fromCityId = new Types.ObjectId(dto.fromCityId);
      }
      if (dto.toCityId !== undefined) {
        cost.toCityId = new Types.ObjectId(dto.toCityId);
      }
      if (dto.amount !== undefined) {
        cost.amount = dto.amount;
      }
      if (dto.currency !== undefined) {
        cost.currency = dto.currency;
      }
      if (dto.dayId !== undefined) {
        cost.dayId = itinerary.days[this.dayIndex(itinerary, dto.dayId)]._id;
      }
    });
  }

  async deleteTransportCost(userId: string, transportId: string): Promise<ItineraryDetailDto> {
    return this.mutate(this.childFilter(userId, 'transportCosts._id', transportId, 'Transport cost'), (itinerary) => {
      itinerary.transportCosts = itinerary.transportCosts.filter((entry) => !entry._id.equals(transportId));
    });
  }

  async linkBooking(userId: string, itineraryId: string, dto: LinkBookingDto): Promise<ItineraryDetailDto> {
    const bookingId = new Types.ObjectId(dto.bookingId);
    const [booking] = await this.presenter.findBookings([bookingId]);
    if (!booking || !booking.userId.equals(userId)) {
      throw new NotFoundException('Booking not found.');
    }
    if (booking.status !== BookingStatus.CONFIRMED && booking.status !== BookingStatus.COMPLETED) {
      throw new BadRequestException('Only Confirmed or Completed bookings can be linked to an itinerary.');
    }
    return this.mutate(this.ownedFilter(userId, itineraryId), (itinerary) => {
      const day = itinerary.days[this.dayIndex(itinerary, dto.dayId)];
      const alreadyLinked = itinerary.days.some((entry) => (entry.bookingIds ?? []).some((id) => id.equals(bookingId)));
      if (alreadyLinked) {
        throw new ConflictException('This booking is already linked to this itinerary.');
      }
      day.bookingIds = [...(day.bookingIds ?? []), bookingId];
    });
  }

  async unlinkBooking(userId: string, itineraryId: string, bookingId: string): Promise<ItineraryDetailDto> {
    const id = toObjectIdOr404(bookingId, 'Booking');
    return this.mutate(this.ownedFilter(userId, itineraryId), (itinerary) => {
      let removed = false;
      for (const day of itinerary.days) {
        const remaining = (day.bookingIds ?? []).filter((entry) => !entry.equals(id));
        removed ||= remaining.length !== (day.bookingIds ?? []).length;
        day.bookingIds = remaining;
      }
      if (!removed) {
        throw new NotFoundException('This booking is not linked to this itinerary.');
      }
    });
  }

  private ownedFilter(userId: string, itineraryId: string) {
    return {
      filter: { _id: toObjectIdOr404(itineraryId, 'Itinerary'), userId: new Types.ObjectId(userId) },
      notFound: 'Itinerary not found.',
    };
  }

  private childFilter(userId: string, path: string, childId: string, entity: string) {
    return {
      filter: { [path]: toObjectIdOr404(childId, entity), userId: new Types.ObjectId(userId) },
      notFound: `${entity} not found.`,
    };
  }

  private async mutate(
    target: ItineraryMutationTarget,
    change: (itinerary: ItineraryRecord) => void,
  ): Promise<ItineraryDetailDto> {
    const document = await this.itineraryModel.findOne(target.filter).exec();
    if (!document) {
      throw new NotFoundException(target.notFound);
    }

    const itinerary = document.toObject() as unknown as ItineraryRecord;
    change(itinerary);

    document.set({
      title: itinerary.title,
      countries: itinerary.countries,
      startDate: itinerary.startDate,
      visibility: itinerary.visibility,
      days: itinerary.days,
      transportCosts: itinerary.transportCosts,
    });
    await document.save().catch(this.rethrowValidation);
    return this.presenter.detail(document.toObject() as unknown as ItineraryRecord);
  }

  private dayIndex(itinerary: ItineraryRecord, dayId: string): number {
    const index = itinerary.days.findIndex((day) => day._id.toString() === dayId);
    if (index === -1) {
      throw new NotFoundException('Day not found in this itinerary.');
    }
    return index;
  }

  private findActivity(itinerary: ItineraryRecord, activityId: string) {
    const activity = itinerary.days
      .flatMap((day) => day.activities)
      .find((entry) => entry._id.toString() === activityId);
    if (!activity) {
      throw new NotFoundException('Activity not found.');
    }
    return activity;
  }

  private assertCostHasCurrency(cost: number | null | undefined, currency: string | null | undefined) {
    if (cost !== undefined && cost !== null && !currency) {
      throw new BadRequestException('currency is required when cost is given.');
    }
  }

  private readonly rethrowValidation = (error: unknown): never => {
    if (error instanceof Error && error.name === 'ValidationError' && 'errors' in error) {
      const issues = Object.values((error as MongooseValidationError).errors);
      throw new BadRequestException(issues.map((issue) => issue.message));
    }
    throw error;
  };
}
