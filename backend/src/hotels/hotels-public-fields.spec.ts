import { describe, expect, it, vi } from 'vitest';
import { Types, type Model } from 'mongoose';
import { ProviderStatus } from '../database/schemas/provider.schema.js';
import { UserActivityStatus } from '../database/schemas/user.schema.js';
import { HotelsService } from './hotels.service.js';

// HTL-02, HTL-24, GEN-10, ACC-12: public hotel details and reviews (additive fields, hidden reviews excluded)

const hotelId = new Types.ObjectId();
const cityId = new Types.ObjectId();
const countryId = new Types.ObjectId();
const roomId = new Types.ObjectId();

const exec = <T>(value: T) => ({ exec: vi.fn().mockResolvedValue(value) });
const lean = <T>(value: T) => ({ lean: vi.fn().mockReturnValue(exec(value)) });

function hotelDoc() {
  return {
    _id: hotelId,
    name: 'Caldera Limestone Suites',
    description: 'Suites on the caldera.',
    address: 'Nomikos Cliff Path 14, Oia',
    cityId,
    imageUrls: [],
    starClass: 5,
    amenities: ['Wi-Fi'],
    checkingPolicy: { checkInTime: 900, checkOutTime: 660 },
    cancellationPolicies: [],
    averageRating: 4.9,
    status: ProviderStatus.ACTIVE,
    moderatorId: new Types.ObjectId(),
  };
}

function reviewBooking(user: unknown, rating = 5) {
  return {
    _id: new Types.ObjectId(),
    userId: user,
    review: { _id: new Types.ObjectId(), rating, comment: 'Lovely', reply: null, createdAt: new Date('2026-11-13T00:00:00Z') },
  };
}

function setup({ reviewDocs = [] as unknown[], total = reviewDocs.length } = {}) {
  const reviewQuery = {
    sort: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    lean: vi.fn().mockReturnThis(),
    exec: vi.fn().mockResolvedValue(reviewDocs),
  };
  const hotelModel = { findById: vi.fn().mockReturnValue(exec(hotelDoc())) };
  const roomModel = { find: vi.fn().mockReturnValue({ distinct: vi.fn().mockReturnValue(exec([roomId])) }) };
  const bookingModel = {
    find: vi.fn().mockReturnValue(reviewQuery),
    countDocuments: vi.fn().mockReturnValue(exec(total)),
  };
  const cityModel = { find: vi.fn().mockReturnValue(lean([{ _id: cityId, name: 'Santorini', countryId }])) };
  const countryModel = { find: vi.fn().mockReturnValue(lean([{ _id: countryId, name: 'Greece' }])) };
  const service = new HotelsService(
    hotelModel as unknown as Model<never>,
    roomModel as unknown as Model<never>,
    {} as never,
    bookingModel as unknown as Model<never>,
    {} as never,
    cityModel as unknown as Model<never>,
    countryModel as unknown as Model<never>,
    {} as never,
  );
  return { service, bookingModel, reviewQuery };
}

const visibleFilter = { 'rooms.roomId': { $in: [roomId] }, review: { $ne: null }, 'review.isHidden': { $ne: true } };

describe('GET /api/hotels/:id/reviews — reviewer names and hidden reviews (HTL-24, GEN-10, ACC-12)', () => {
  it('excludes hidden reviews from the list and the counts', async () => {
    const { service, bookingModel } = setup();
    const page = await service.listHotelReviews(hotelId.toString(), { page: 1, limit: 10 });
    expect(bookingModel.find).toHaveBeenCalledWith(visibleFilter);
    expect(bookingModel.countDocuments).toHaveBeenCalledWith(visibleFilter);
    expect(page.total).toBe(0);
    expect(page.ratingsCount).toBe(0);
    expect(page.averageRating).toBe(0);
  });

  it('populates the fields that exist on User (fullName, status), not firstName/lastName', async () => {
    const { service, reviewQuery } = setup();
    await service.listHotelReviews(hotelId.toString(), { page: 1, limit: 10 });
    expect(reviewQuery.populate).toHaveBeenCalledWith('userId', 'fullName status');
  });

  it('returns the reviewer full name with id, keeping _id for compatibility', async () => {
    const userId = new Types.ObjectId();
    const { service } = setup({
      reviewDocs: [reviewBooking({ _id: userId, fullName: 'Nadia Haddad', status: UserActivityStatus.ACTIVE })],
    });
    const page = await service.listHotelReviews(hotelId.toString(), { page: 1, limit: 10 });
    expect(page.items[0].user).toEqual({ _id: userId.toString(), id: userId.toString(), fullName: 'Nadia Haddad' });
  });

  it('shows a deactivated reviewer as "Deleted user" with a null id (ACC-12)', async () => {
    const userId = new Types.ObjectId();
    const { service } = setup({
      reviewDocs: [reviewBooking({ _id: userId, fullName: 'Deleted user', status: UserActivityStatus.INACTIVE })],
    });
    const page = await service.listHotelReviews(hotelId.toString(), { page: 1, limit: 10 });
    expect(page.items[0].user).toEqual({ _id: userId.toString(), id: null, fullName: 'Deleted user' });
  });

  it('keeps user null when the account no longer exists', async () => {
    const { service } = setup({ reviewDocs: [reviewBooking(null)] });
    const page = await service.listHotelReviews(hotelId.toString(), { page: 1, limit: 10 });
    expect(page.items[0].user).toBeNull();
  });
});

describe('GET /api/hotels/:id — city, country and reviewCount (HTL-02)', () => {
  it('adds location names and the visible review count without changing existing fields', async () => {
    const { service, bookingModel } = setup({ total: 2 });
    const details = await service.getHotelDetails(hotelId.toString(), {});
    expect(details).toMatchObject({
      id: hotelId.toString(),
      name: 'Caldera Limestone Suites',
      cityId: cityId.toString(),
      averageRating: 4.9,
      checkInTime: '15:00',
      city: 'Santorini',
      country: 'Greece',
      reviewCount: 2,
    });
    expect(bookingModel.countDocuments).toHaveBeenCalledWith(visibleFilter);
  });

  it('returns null names when the city is unknown', async () => {
    const { service } = setup();
    const cityModel = (service as unknown as { cityModel: { find: ReturnType<typeof vi.fn> } }).cityModel;
    cityModel.find.mockReturnValue(lean([]));
    const details = await service.getHotelDetails(hotelId.toString(), {});
    expect(details.city).toBeNull();
    expect(details.country).toBeNull();
  });
});
