import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { CabinType, FlightStatus } from '../database/schemas/flight.schema.js';
import { ProviderStatus } from '../database/schemas/provider.schema.js';
import { FlightSearchService } from './flight-search.service.js';

function chain<T>(result: T) {
  const q = {
    select: vi.fn(() => q),
    lean: vi.fn(() => q),
    exec: vi.fn().mockResolvedValue(result),
  };
  return q;
}

describe('FlightSearchService.getFlightDetails (FLT-30)', () => {
  it('returns Departed status when a scheduled flight departure time has passed', async () => {
    const flightId = new Types.ObjectId();
    const airlineId = new Types.ObjectId();
    const depAirportId = new Types.ObjectId();
    const arrAirportId = new Types.ObjectId();
    const cityId = new Types.ObjectId();

    const flightModel = {
      findById: vi.fn(() =>
        chain({
          _id: flightId,
          airlineId,
          number: '404',
          status: FlightStatus.SCHEDULED,
          departure: { airportId: depAirportId, timestamp: new Date(Date.now() - 3600_000) },
          arrival: { airportId: arrAirportId, timestamp: new Date(Date.now() + 3600_000) },
          maxBagWeight: 23,
          cabins: [
            {
              name: CabinType.ECONOMY,
              seatPrice: 12000,
              freeBagCount: 1,
              freeBagWeight: 23,
              seats: [],
            },
          ],
        }),
      ),
    };
    const airlineModel = {
      find: vi.fn(() =>
        chain([
          {
            _id: airlineId,
            name: 'Trava Air',
            iataCode: 'TA',
            logoUrl: null,
            status: ProviderStatus.ACTIVE,
            bagPolicy: { priceExtraBag: 2000, maxExtraBagCount: 2 },
            cancellationPolicies: [],
          },
        ]),
      ),
    };
    const airportModel = {
      find: vi.fn(() =>
        chain([
          { _id: depAirportId, iataCode: 'CAI', name: 'Cairo', cityId },
          { _id: arrAirportId, iataCode: 'DXB', name: 'Dubai', cityId },
        ]),
      ),
    };
    const cityModel = {
      find: vi.fn(() => chain([{ _id: cityId, timeZone: 'UTC' }])),
    };

    const service = new FlightSearchService(
      flightModel as never,
      airlineModel as never,
      airportModel as never,
      cityModel as never,
    );

    const details = await service.getFlightDetails(flightId.toString());
    expect(details.status).toBe(FlightStatus.DEPARTED);
  });
});
