import { ConflictException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FavouriteType } from '../database/schemas/favourite.schema.js';
import { ItineraryVisibility } from '../database/schemas/itinerary.schema.js';
import { ProviderStatus } from '../database/schemas/provider.schema.js';
import { UserActivityStatus } from '../database/schemas/user.schema.js';
import { FAVOURITES_PAGE_SIZE, FavouritesService } from './favourites.service.js';

function createQueryChain<T>(result: T) {
  const chain = {
    sort: vi.fn(() => chain),
    select: vi.fn(() => chain),
    lean: vi.fn(() => chain),
    exec: vi.fn().mockResolvedValue(result),
  };
  return chain;
}

describe('FavouritesService (BON-02)', () => {
  const userId = new Types.ObjectId().toString();
  const hotelId = new Types.ObjectId();
  const itineraryId = new Types.ObjectId();
  const authorId = new Types.ObjectId();
  const cityId = new Types.ObjectId();
  const countryId = new Types.ObjectId();

  let favouriteModel: {
    findOne: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    deleteOne: ReturnType<typeof vi.fn>;
    exists: ReturnType<typeof vi.fn>;
    find: ReturnType<typeof vi.fn>;
  };
  let hotelModel: { findOne: ReturnType<typeof vi.fn>; find: ReturnType<typeof vi.fn> };
  let itineraryModel: { findOne: ReturnType<typeof vi.fn>; find: ReturnType<typeof vi.fn> };
  let cityModel: { findById: ReturnType<typeof vi.fn>; find: ReturnType<typeof vi.fn> };
  let countryModel: { findById: ReturnType<typeof vi.fn>; find: ReturnType<typeof vi.fn> };
  let userModel: { findById: ReturnType<typeof vi.fn>; find: ReturnType<typeof vi.fn> };
  let service: FavouritesService;

  beforeEach(() => {
    favouriteModel = {
      findOne: vi.fn(),
      create: vi.fn(),
      deleteOne: vi.fn(),
      exists: vi.fn(),
      find: vi.fn(),
    };
    hotelModel = {
      findOne: vi.fn(),
      find: vi.fn(),
    };
    itineraryModel = {
      findOne: vi.fn(),
      find: vi.fn(),
    };
    cityModel = {
      findById: vi.fn(() => createQueryChain({ _id: cityId, name: 'Cairo', countryId })),
      find: vi.fn(() => createQueryChain([{ _id: cityId, name: 'Cairo', countryId }])),
    };
    countryModel = {
      findById: vi.fn(() => createQueryChain({ _id: countryId, name: 'Egypt' })),
      find: vi.fn(() => createQueryChain([{ _id: countryId, name: 'Egypt' }])),
    };
    userModel = {
      findById: vi.fn(() => createQueryChain({ _id: authorId, fullName: 'Amina', status: UserActivityStatus.ACTIVE })),
      find: vi.fn(() => createQueryChain([{ _id: authorId, fullName: 'Amina', status: UserActivityStatus.ACTIVE }])),
    };

    service = new FavouritesService(
      favouriteModel as never,
      hotelModel as never,
      itineraryModel as never,
      cityModel as never,
      countryModel as never,
      userModel as never,
    );
  });

  it('adds an active hotel to favourites', async () => {
    hotelModel.findOne.mockReturnValue(
      createQueryChain({
        _id: hotelId,
        name: 'Nile Palace',
        address: '12 Corniche',
        starClass: 5,
        averageRating: 4.8,
        imageUrls: ['https://example.com/hotel.jpg'],
        cityId,
        status: ProviderStatus.ACTIVE,
      }),
    );
    favouriteModel.findOne.mockReturnValue(createQueryChain(null));
    const favId = new Types.ObjectId();
    const createdAt = new Date('2026-12-10T10:00:00.000Z');
    favouriteModel.create.mockResolvedValue({
      toObject: () => ({
        _id: favId,
        userId: new Types.ObjectId(userId),
        itemType: FavouriteType.HOTEL,
        itemId: hotelId,
        createdAt,
      }),
    });

    const result = await service.add(userId, {
      itemType: FavouriteType.HOTEL,
      itemId: hotelId.toString(),
    });

    expect(result).toEqual({
      id: favId.toString(),
      itemType: FavouriteType.HOTEL,
      itemId: hotelId.toString(),
      createdAt: createdAt.toISOString(),
      hotel: {
        id: hotelId.toString(),
        name: 'Nile Palace',
        address: '12 Corniche',
        starClass: 5,
        averageRating: 4.8,
        imageUrl: 'https://example.com/hotel.jpg',
        cityName: 'Cairo',
        countryName: 'Egypt',
      },
      itinerary: null,
    });
  });

  it('throws ConflictException when saving a duplicate favourite', async () => {
    hotelModel.findOne.mockReturnValue(
      createQueryChain({
        _id: hotelId,
        name: 'Nile Palace',
        starClass: 5,
        status: ProviderStatus.ACTIVE,
      }),
    );
    favouriteModel.findOne.mockReturnValue(
      createQueryChain({ _id: new Types.ObjectId(), itemType: FavouriteType.HOTEL, itemId: hotelId }),
    );

    await expect(
      service.add(userId, { itemType: FavouriteType.HOTEL, itemId: hotelId.toString() }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('throws NotFoundException when saving a deactivated or missing hotel', async () => {
    hotelModel.findOne.mockReturnValue(createQueryChain(null));

    await expect(
      service.add(userId, { itemType: FavouriteType.HOTEL, itemId: hotelId.toString() }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('throws NotFoundException when saving a private or hidden itinerary', async () => {
    itineraryModel.findOne.mockReturnValue(createQueryChain(null));

    await expect(
      service.add(userId, { itemType: FavouriteType.ITINERARY, itemId: itineraryId.toString() }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('removes an existing favourite and throws NotFoundException if missing', async () => {
    favouriteModel.deleteOne.mockReturnValue({ exec: vi.fn().mockResolvedValue({ deletedCount: 1 }) });
    await expect(service.remove(userId, FavouriteType.HOTEL, hotelId.toString())).resolves.toEqual({ removed: true });

    favouriteModel.deleteOne.mockReturnValue({ exec: vi.fn().mockResolvedValue({ deletedCount: 0 }) });
    await expect(service.remove(userId, FavouriteType.HOTEL, hotelId.toString())).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lists paginated favourites (10 per page) and excludes deactivated hotels or hidden itineraries', async () => {
    const activeHotelIds = Array.from({ length: 11 }, () => new Types.ObjectId());
    const deactivatedHotelId = new Types.ObjectId();
    const hiddenItineraryId = new Types.ObjectId();

    const savedDocs = [
      ...activeHotelIds.map((id) => ({
        _id: new Types.ObjectId(),
        userId: new Types.ObjectId(userId),
        itemType: FavouriteType.HOTEL,
        itemId: id,
        createdAt: new Date(),
      })),
      {
        _id: new Types.ObjectId(),
        userId: new Types.ObjectId(userId),
        itemType: FavouriteType.HOTEL,
        itemId: deactivatedHotelId,
        createdAt: new Date(),
      },
      {
        _id: new Types.ObjectId(),
        userId: new Types.ObjectId(userId),
        itemType: FavouriteType.ITINERARY,
        itemId: hiddenItineraryId,
        createdAt: new Date(),
      },
      {
        _id: new Types.ObjectId(),
        userId: new Types.ObjectId(userId),
        itemType: FavouriteType.ITINERARY,
        itemId: itineraryId,
        createdAt: new Date(),
      },
    ];

    favouriteModel.find.mockReturnValue(createQueryChain(savedDocs));
    hotelModel.find.mockReturnValue(
      createQueryChain(
        activeHotelIds.map((id, idx) => ({
          _id: id,
          name: `Hotel ${idx + 1}`,
          starClass: 4,
          averageRating: 4.5,
          cityId,
          status: ProviderStatus.ACTIVE,
        })),
      ),
    );
    itineraryModel.find.mockReturnValue(
      createQueryChain([
        {
          _id: itineraryId,
          userId: authorId,
          title: 'Cairo & Luxor',
          countries: ['EG'],
          startDate: new Date('2026-12-20T00:00:00.000Z'),
          days: [{}, {}],
          visibility: ItineraryVisibility.PUBLIC,
          isHidden: false,
        },
      ]),
    );

    const page1 = await service.list(userId, { page: 1 });
    expect(page1.pageSize).toBe(FAVOURITES_PAGE_SIZE);
    expect(page1.total).toBe(12);
    expect(page1.totalPages).toBe(2);
    expect(page1.items).toHaveLength(10);

    const page2 = await service.list(userId, { page: 2 });
    expect(page2.items).toHaveLength(2);
    expect(page2.items[1]?.itinerary?.title).toBe('Cairo & Luxor');
  });
});
