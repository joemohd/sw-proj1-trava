import { BadRequestException } from '@nestjs/common';
import { PublicItinerariesService } from './public-itineraries.service.js';
import type { PublicSearchQueryDto } from './dto/query.dto.js';

const chainQuery = (result: unknown) => {
  const q: Record<string, ReturnType<typeof vi.fn>> = {
    exec: vi.fn().mockResolvedValue(result),
  };
  for (const method of ['select', 'lean', 'sort']) {
    q[method] = vi.fn().mockReturnValue(q);
  }
  return q;
};

describe('PublicItinerariesService (ITN-18, ITN-21)', () => {
  let itineraryModel: Record<string, ReturnType<typeof vi.fn>>;
  let currencyModel: Record<string, ReturnType<typeof vi.fn>>;
  let service: PublicItinerariesService;

  beforeEach(() => {
    itineraryModel = { find: vi.fn(), countDocuments: vi.fn() };
    currencyModel = {
      find: vi.fn(() =>
        chainQuery([
          { currency: 'EGP', name: 'Egyptian Pound' },
          { currency: 'USD', name: 'United States Dollar' },
        ]),
      ),
    };
    service = new PublicItinerariesService(
      itineraryModel as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      currencyModel as never,
      {} as never,
      {} as never,
    );
  });

  it('ITN-21, GEN-13: rejects minDays greater than maxDays before querying', async () => {
    const query = { page: 1, minDays: 5, maxDays: 3 } as PublicSearchQueryDto;
    await expect(service.search(query)).rejects.toBeInstanceOf(BadRequestException);
    expect(itineraryModel.find).not.toHaveBeenCalled();
  });

  it('ITN-18: lists the seeded currencies as { code, name }', async () => {
    await expect(service.currencies()).resolves.toEqual([
      { code: 'EGP', name: 'Egyptian Pound' },
      { code: 'USD', name: 'United States Dollar' },
    ]);
  });
});
