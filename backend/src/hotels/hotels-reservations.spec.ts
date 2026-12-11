import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { UserRole } from '../database/schemas/user.schema.js';
import { HotelsService } from './hotels.service.js';

describe('HotelsService.reservationsForHotel (HTL-22)', () => {
  it('populates guest fullName and emailAddress from UserSchema', async () => {
    const hotelId = new Types.ObjectId();
    const moderatorId = new Types.ObjectId();
    const roomId = new Types.ObjectId();

    const hotelModel = {
      findById: vi.fn(() => ({
        exec: vi.fn().mockResolvedValue({ _id: hotelId, moderatorId }),
      })),
    };
    const roomModel = {
      find: vi.fn(() => ({
        distinct: vi.fn(() => ({ exec: vi.fn().mockResolvedValue([roomId]) })),
      })),
    };
    const populate = vi.fn().mockReturnThis();
    const hotelBookingModel = {
      find: vi.fn(() => ({
        sort: vi.fn().mockReturnThis(),
        skip: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        populate,
        lean: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue([
          {
            _id: new Types.ObjectId(),
            userId: { _id: new Types.ObjectId(), fullName: 'Amina Hassan', emailAddress: 'amina@trava.test' },
            rooms: [{ roomId, guestAges: [30, 28] }],
            startDate: new Date('2026-12-20T00:00:00.000Z'),
            nightsCount: 2,
            status: 'confirmed',
            cost: 30000,
          },
        ]),
      })),
      countDocuments: vi.fn(() => ({ exec: vi.fn().mockResolvedValue(1) })),
    };

    const service = new HotelsService(
      hotelModel as never,
      roomModel as never,
      {} as never,
      hotelBookingModel as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    const res = await service.reservationsForHotel(
      hotelId.toString(),
      { id: moderatorId.toString(), role: UserRole.HOTEL_MODERATOR } as never,
      { page: 1, limit: 10 },
    );

    expect(populate).toHaveBeenCalledWith('userId', 'fullName emailAddress');
    expect(res.items[0]?.guest).toEqual(
      expect.objectContaining({ fullName: 'Amina Hassan', emailAddress: 'amina@trava.test' }),
    );
  });
});
