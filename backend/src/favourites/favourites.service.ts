import { ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { City } from '../database/schemas/city.schema.js';
import { Country } from '../database/schemas/country.schema.js';
import { Favourite, FavouriteType } from '../database/schemas/favourite.schema.js';
import { Itinerary, ItineraryVisibility } from '../database/schemas/itinerary.schema.js';
import { Hotel, ProviderStatus } from '../database/schemas/provider.schema.js';
import { User, UserActivityStatus } from '../database/schemas/user.schema.js';
import {
  AddFavouriteDto,
  FavouriteHotelSummaryDto,
  FavouriteItemDto,
  FavouriteItinerarySummaryDto,
  FavouriteStatusDto,
  FavouritesPageDto,
  ListFavouritesQueryDto,
  RemoveFavouriteResponseDto,
} from './dto/favourites.dto.js';

export const FAVOURITES_PAGE_SIZE = 10;

interface FavouriteRecord extends Favourite {
  _id: Types.ObjectId;
  createdAt?: Date;
}

interface HotelLean {
  _id: Types.ObjectId;
  name: string;
  address?: string;
  starClass: number;
  averageRating?: number;
  imageUrls?: string[];
  cityId?: Types.ObjectId;
  status: ProviderStatus;
}

interface ItineraryLean {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  countries: string[];
  startDate: Date;
  days?: unknown[];
  visibility: ItineraryVisibility;
  isHidden?: boolean;
}

interface CityLean {
  _id: Types.ObjectId;
  name: string;
  countryId?: Types.ObjectId;
}

interface CountryLean {
  _id: Types.ObjectId;
  name: string;
}

interface AuthorLean {
  _id: Types.ObjectId;
  fullName?: string;
  username?: string;
  status: UserActivityStatus;
}

interface MongoDuplicateError {
  code?: number;
}

@Injectable()
export class FavouritesService {
  constructor(
    @InjectModel(Favourite.name) private readonly favouriteModel: Model<Favourite>,
    @InjectModel(Hotel.name) private readonly hotelModel: Model<Hotel>,
    @InjectModel(Itinerary.name) private readonly itineraryModel: Model<Itinerary>,
    @Optional() @InjectModel(City.name) private readonly cityModel?: Model<City>,
    @Optional() @InjectModel(Country.name) private readonly countryModel?: Model<Country>,
    @Optional() @InjectModel(User.name) private readonly userModel?: Model<User>,
  ) {}

  async add(userId: string, dto: AddFavouriteDto): Promise<FavouriteItemDto> {
    const userObjectId = new Types.ObjectId(userId);
    const itemObjectId = new Types.ObjectId(dto.itemId);

    let hotelSummary: FavouriteHotelSummaryDto | null = null;
    let itinerarySummary: FavouriteItinerarySummaryDto | null = null;

    if (dto.itemType === FavouriteType.HOTEL) {
      const hotel = await this.loadActiveHotel(itemObjectId);
      if (!hotel) {
        throw new NotFoundException('Hotel not found.');
      }
      hotelSummary = await this.buildHotelSummary(hotel);
    } else {
      const itinerary = await this.loadPublicItinerary(itemObjectId);
      if (!itinerary) {
        throw new NotFoundException('Public itinerary not found.');
      }
      itinerarySummary = await this.buildItinerarySummary(itinerary);
    }

    const existing = await this.favouriteModel
      .findOne({ userId: userObjectId, itemType: dto.itemType, itemId: itemObjectId })
      .lean<FavouriteRecord>()
      .exec();
    if (existing) {
      throw new ConflictException('Already saved to favourites.');
    }

    let createdRecord: FavouriteRecord;
    try {
      const created = await this.favouriteModel.create({
        userId: userObjectId,
        itemType: dto.itemType,
        itemId: itemObjectId,
      });
      if (typeof created.toObject === 'function') {
        createdRecord = created.toObject() as FavouriteRecord;
      } else {
        createdRecord = created as unknown as FavouriteRecord;
      }
    } catch (error) {
      const mongoError = error as MongoDuplicateError | null;
      if (mongoError?.code === 11000) {
        throw new ConflictException('Already saved to favourites.');
      }
      throw error;
    }

    return {
      id: createdRecord._id.toString(),
      itemType: createdRecord.itemType,
      itemId: createdRecord.itemId.toString(),
      createdAt: (createdRecord.createdAt ?? new Date()).toISOString(),
      hotel: hotelSummary,
      itinerary: itinerarySummary,
    };
  }

  async remove(userId: string, itemType: FavouriteType, itemId: string): Promise<RemoveFavouriteResponseDto> {
    if (!isValidObjectId(itemId)) {
      throw new NotFoundException('Favourite not found.');
    }
    const result = await this.favouriteModel
      .deleteOne({
        userId: new Types.ObjectId(userId),
        itemType,
        itemId: new Types.ObjectId(itemId),
      })
      .exec();
    if (!result.deletedCount) {
      throw new NotFoundException('Favourite not found.');
    }
    return { removed: true };
  }

  async isFavourite(userId: string, itemType: FavouriteType, itemId: string): Promise<FavouriteStatusDto> {
    if (!isValidObjectId(itemId)) {
      return { isFavourite: false };
    }
    const found = await this.favouriteModel
      .exists({
        userId: new Types.ObjectId(userId),
        itemType,
        itemId: new Types.ObjectId(itemId),
      })
      .exec();
    return { isFavourite: Boolean(found) };
  }

  async list(userId: string, query: ListFavouritesQueryDto): Promise<FavouritesPageDto> {
    const userObjectId = new Types.ObjectId(userId);
    const page = query.page ?? 1;
    const filter: Record<string, unknown> = { userId: userObjectId };
    if (query.itemType) {
      filter.itemType = query.itemType;
    }

    const allSaved = await this.favouriteModel
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .lean<FavouriteRecord[]>()
      .exec();

    if (allSaved.length === 0) {
      return {
        items: [],
        page,
        pageSize: FAVOURITES_PAGE_SIZE,
        total: 0,
        totalPages: 0,
      };
    }

    const hotelIds = allSaved
      .filter((fav) => fav.itemType === FavouriteType.HOTEL)
      .map((fav) => fav.itemId);
    const itineraryIds = allSaved
      .filter((fav) => fav.itemType === FavouriteType.ITINERARY)
      .map((fav) => fav.itemId);

    const [hotelsMap, itinerariesMap] = await Promise.all([
      this.loadHotelsMap(hotelIds),
      this.loadItinerariesMap(itineraryIds),
    ]);

    const visibleItems: FavouriteItemDto[] = [];
    for (const fav of allSaved) {
      const key = fav.itemId.toString();
      if (fav.itemType === FavouriteType.HOTEL) {
        const hotel = hotelsMap.get(key);
        if (!hotel) {
          continue;
        }
        visibleItems.push({
          id: fav._id.toString(),
          itemType: fav.itemType,
          itemId: key,
          createdAt: (fav.createdAt ?? new Date()).toISOString(),
          hotel,
          itinerary: null,
        });
      } else {
        const itinerary = itinerariesMap.get(key);
        if (!itinerary) {
          continue;
        }
        visibleItems.push({
          id: fav._id.toString(),
          itemType: fav.itemType,
          itemId: key,
          createdAt: (fav.createdAt ?? new Date()).toISOString(),
          hotel: null,
          itinerary,
        });
      }
    }

    const total = visibleItems.length;
    const start = (page - 1) * FAVOURITES_PAGE_SIZE;
    const paged = visibleItems.slice(start, start + FAVOURITES_PAGE_SIZE);

    return {
      items: paged,
      page,
      pageSize: FAVOURITES_PAGE_SIZE,
      total,
      totalPages: Math.ceil(total / FAVOURITES_PAGE_SIZE),
    };
  }

  private async loadActiveHotel(hotelId: Types.ObjectId): Promise<HotelLean | null> {
    return this.hotelModel
      .findOne({ _id: hotelId, status: ProviderStatus.ACTIVE })
      .select('name address starClass averageRating imageUrls cityId status')
      .lean<HotelLean>()
      .exec();
  }

  private async loadPublicItinerary(itineraryId: Types.ObjectId): Promise<ItineraryLean | null> {
    const itinerary = await this.itineraryModel
      .findOne({
        _id: itineraryId,
        visibility: ItineraryVisibility.PUBLIC,
        isHidden: { $ne: true },
      })
      .select('userId title countries startDate days visibility isHidden')
      .lean<ItineraryLean>()
      .exec();
    if (!itinerary) {
      return null;
    }
    if (this.userModel) {
      const author = await this.userModel
        .findById(itinerary.userId)
        .select('status')
        .lean<AuthorLean>()
        .exec();
      if (author && author.status !== UserActivityStatus.ACTIVE) {
        return null;
      }
    }
    return itinerary;
  }

  private async buildHotelSummary(hotel: HotelLean): Promise<FavouriteHotelSummaryDto> {
    let cityName: string | null = null;
    let countryName: string | null = null;
    if (hotel.cityId && this.cityModel) {
      const city = await this.cityModel.findById(hotel.cityId).select('name countryId').lean<CityLean>().exec();
      if (city) {
        cityName = city.name;
        if (city.countryId && this.countryModel) {
          const country = await this.countryModel.findById(city.countryId).select('name').lean<CountryLean>().exec();
          if (country) {
            countryName = country.name;
          }
        }
      }
    }
    return {
      id: hotel._id.toString(),
      name: hotel.name,
      address: hotel.address,
      starClass: hotel.starClass,
      averageRating: hotel.averageRating ?? 0,
      imageUrl: hotel.imageUrls?.[0] ?? null,
      cityName,
      countryName,
    };
  }

  private async buildItinerarySummary(itinerary: ItineraryLean): Promise<FavouriteItinerarySummaryDto> {
    let authorName: string | null = null;
    if (this.userModel) {
      const author = await this.userModel
        .findById(itinerary.userId)
        .select('fullName username')
        .lean<AuthorLean>()
        .exec();
      if (author) {
        authorName = author.fullName ?? author.username ?? null;
      }
    }
    return {
      id: itinerary._id.toString(),
      title: itinerary.title,
      countries: itinerary.countries ?? [],
      startDate: itinerary.startDate.toISOString(),
      dayCount: itinerary.days?.length ?? 0,
      authorName,
    };
  }

  private async loadHotelsMap(ids: Types.ObjectId[]): Promise<Map<string, FavouriteHotelSummaryDto>> {
    const map = new Map<string, FavouriteHotelSummaryDto>();
    if (ids.length === 0) {
      return map;
    }
    const hotels = await this.hotelModel
      .find({ _id: { $in: ids }, status: ProviderStatus.ACTIVE })
      .select('name address starClass averageRating imageUrls cityId status')
      .lean<HotelLean[]>()
      .exec();

    const cityIds = hotels.map((h) => h.cityId).filter((id): id is Types.ObjectId => Boolean(id));
    const citiesMap = new Map<string, CityLean>();
    const countriesMap = new Map<string, CountryLean>();
    if (cityIds.length > 0 && this.cityModel) {
      const cities = await this.cityModel
        .find({ _id: { $in: cityIds } })
        .select('name countryId')
        .lean<CityLean[]>()
        .exec();
      for (const city of cities) {
        citiesMap.set(city._id.toString(), city);
      }
      const countryIds = cities.map((c) => c.countryId).filter((id): id is Types.ObjectId => Boolean(id));
      if (countryIds.length > 0 && this.countryModel) {
        const countries = await this.countryModel
          .find({ _id: { $in: countryIds } })
          .select('name')
          .lean<CountryLean[]>()
          .exec();
        for (const country of countries) {
          countriesMap.set(country._id.toString(), country);
        }
      }
    }

    for (const hotel of hotels) {
      let cityName: string | null = null;
      let countryName: string | null = null;
      if (hotel.cityId) {
        const city = citiesMap.get(hotel.cityId.toString());
        if (city) {
          cityName = city.name;
          if (city.countryId) {
            countryName = countriesMap.get(city.countryId.toString())?.name ?? null;
          }
        }
      }
      map.set(hotel._id.toString(), {
        id: hotel._id.toString(),
        name: hotel.name,
        address: hotel.address,
        starClass: hotel.starClass,
        averageRating: hotel.averageRating ?? 0,
        imageUrl: hotel.imageUrls?.[0] ?? null,
        cityName,
        countryName,
      });
    }
    return map;
  }

  private async loadItinerariesMap(ids: Types.ObjectId[]): Promise<Map<string, FavouriteItinerarySummaryDto>> {
    const map = new Map<string, FavouriteItinerarySummaryDto>();
    if (ids.length === 0) {
      return map;
    }
    const itineraries = await this.itineraryModel
      .find({
        _id: { $in: ids },
        visibility: ItineraryVisibility.PUBLIC,
        isHidden: { $ne: true },
      })
      .select('userId title countries startDate days visibility isHidden')
      .lean<ItineraryLean[]>()
      .exec();

    const authorsMap = new Map<string, AuthorLean>();
    if (itineraries.length > 0 && this.userModel) {
      const authorIds = itineraries.map((it) => it.userId);
      const authors = await this.userModel
        .find({ _id: { $in: authorIds } })
        .select('fullName username status')
        .lean<AuthorLean[]>()
        .exec();
      for (const author of authors) {
        authorsMap.set(author._id.toString(), author);
      }
    }

    for (const itinerary of itineraries) {
      const author = authorsMap.get(itinerary.userId.toString());
      if (author && author.status !== UserActivityStatus.ACTIVE) {
        continue;
      }
      map.set(itinerary._id.toString(), {
        id: itinerary._id.toString(),
        title: itinerary.title,
        countries: itinerary.countries ?? [],
        startDate: itinerary.startDate.toISOString(),
        dayCount: itinerary.days?.length ?? 0,
        authorName: author?.fullName ?? author?.username ?? null,
      });
    }
    return map;
  }
}
