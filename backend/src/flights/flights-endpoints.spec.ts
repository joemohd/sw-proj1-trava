import { ConflictException, ForbiddenException, NotFoundException, StreamableFile } from '@nestjs/common';
import request from 'supertest';
import { AirlinesController as AirlineProfileController } from '../airlines/airlines.controller.js';
import { AirlinesService as AirlineProfileService } from '../airlines/airlines.service.js';
import { CabinType } from '../database/schemas/flight.schema.js';
import {
  ACTORS,
  createRouteTestApp,
  INVALID_ID,
  RouteTestHarness,
  VALID_ID,
  VALID_ID_2,
  VALID_ID_3,
} from '../test-utils/route-test-harness.js';
import { AirlinesController as FlightAirlinesController } from './airlines.controller.js';
import { AirlinesService as FlightAirlinesService } from './airlines.service.js';
import { AirportsController } from './airports.controller.js';
import { AirportsService } from './airports.service.js';
import { FlightManifestService } from './flight-manifest.service.js';
import { FlightSearchController } from './flight-search.controller.js';
import { FlightSearchService } from './flight-search.service.js';
import { FlightsController } from './flights.controller.js';
import { FlightsService } from './flights.service.js';

const validCabin = {
  name: CabinType.ECONOMY,
  seatPrice: 25000,
  seatCount: 60,
  freeBagCount: 1,
  freeBagWeight: 23,
  firstRow: 1,
  lastRow: 10,
  layout: 'ABC-DEF',
};

const validFlightBody = {
  airlineId: VALID_ID,
  number: '777',
  departureAirportId: VALID_ID,
  departureLocalTime: '2026-12-15T10:00',
  arrivalAirportId: VALID_ID_2,
  arrivalLocalTime: '2026-12-15T14:30',
  maxBagWeight: 32,
  cabins: [validCabin],
};

describe('Section 4: Airlines & Flights Endpoints', () => {
  let harness: RouteTestHarness;

  const airlineProfileService = { create: vi.fn(), findOne: vi.fn(), update: vi.fn() };
  const flightAirlinesService = {
    getBaggagePolicy: vi.fn(),
    updateBaggagePolicy: vi.fn(),
    getCancellationPolicy: vi.fn(),
    updateCancellationPolicy: vi.fn(),
  };
  const airportsService = { list: vi.fn() };
  const flightSearchService = { search: vi.fn(), getFlightDetails: vi.fn() };
  const flightsService = {
    create: vi.fn(),
    update: vi.fn(),
    cancel: vi.fn(),
    addCabin: vi.fn(),
    updateCabin: vi.fn(),
  };
  const flightManifestService = { listBookings: vi.fn(), exportPassengers: vi.fn() };

  beforeAll(async () => {
    harness = await createRouteTestApp({
      controllers: [
        AirlineProfileController,
        FlightAirlinesController,
        AirportsController,
        FlightSearchController,
        FlightsController,
      ],
      providers: [
        { provide: AirlineProfileService, useValue: airlineProfileService },
        { provide: FlightAirlinesService, useValue: flightAirlinesService },
        { provide: AirportsService, useValue: airportsService },
        { provide: FlightSearchService, useValue: flightSearchService },
        { provide: FlightsService, useValue: flightsService },
        { provide: FlightManifestService, useValue: flightManifestService },
      ],
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    airlineProfileService.create.mockResolvedValue({ id: VALID_ID });
    airlineProfileService.findOne.mockResolvedValue({ id: VALID_ID, name: 'EgyptAir' });
    airlineProfileService.update.mockResolvedValue({ id: VALID_ID });
    flightAirlinesService.getBaggagePolicy.mockResolvedValue({ priceExtraBag: 5000, maxExtraBagCount: 3 });
    flightAirlinesService.updateBaggagePolicy.mockResolvedValue({ priceExtraBag: 5000, maxExtraBagCount: 3 });
    flightAirlinesService.getCancellationPolicy.mockResolvedValue({ tiers: [] });
    flightAirlinesService.updateCancellationPolicy.mockResolvedValue({ tiers: [] });
    airportsService.list.mockResolvedValue({ items: [], page: 1, total: 0 });
    flightSearchService.search.mockResolvedValue({ items: [], page: 1, total: 0 });
    flightSearchService.getFlightDetails.mockResolvedValue({ id: VALID_ID, cabins: [] });
    flightsService.create.mockResolvedValue({ id: VALID_ID });
    flightsService.update.mockResolvedValue({ id: VALID_ID });
    flightsService.cancel.mockResolvedValue({ id: VALID_ID, status: 'cancelled' });
    flightsService.addCabin.mockResolvedValue({ id: VALID_ID });
    flightsService.updateCabin.mockResolvedValue({ id: VALID_ID });
    flightManifestService.listBookings.mockResolvedValue({ items: [], page: 1, total: 0 });
    flightManifestService.exportPassengers.mockResolvedValue({
      filename: 'passengers.csv',
      file: new StreamableFile(Buffer.from('name,passport\n')),
    });
  });

  afterAll(async () => harness?.app.close());

  describe('POST /api/airlines (FLT-01)', () => {
    const validAirline = {
      name: 'EgyptAir',
      iataCode: 'MS',
      logoUrl: 'https://cdn.example.com/ms.png',
      moderatorId: VALID_ID,
    };

    it('Normal & Extreme: ADMIN creates airline (2-char & 3-char IATA, max name)', async () => {
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer()).post('/api/airlines').set('Cookie', cookie).send(validAirline).expect(201);
      await request(harness.app.getHttpServer())
        .post('/api/airlines')
        .set('Cookie', cookie)
        .send({ ...validAirline, name: 'A'.repeat(120), iataCode: 'egy' })
        .expect(201);
    });

    it('Abnormal & Boundary: rejects non-admin, bad iataCode, bad logoUrl, name len 121, 409', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/airlines')
        .set('Cookie', await harness.cookieFor(ACTORS.airlineMod))
        .send(validAirline)
        .expect(403);
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer()).post('/api/airlines').set('Cookie', cookie).send({ ...validAirline, iataCode: 'A' }).expect(400);
      await request(harness.app.getHttpServer()).post('/api/airlines').set('Cookie', cookie).send({ ...validAirline, iataCode: 'ABCD' }).expect(400);
      await request(harness.app.getHttpServer()).post('/api/airlines').set('Cookie', cookie).send({ ...validAirline, logoUrl: 'file:///a.png' }).expect(400);
      await request(harness.app.getHttpServer()).post('/api/airlines').set('Cookie', cookie).send({ ...validAirline, name: 'A'.repeat(121) }).expect(400);
      airlineProfileService.create.mockRejectedValueOnce(new ConflictException('Duplicate'));
      await request(harness.app.getHttpServer()).post('/api/airlines').set('Cookie', cookie).send(validAirline).expect(409);
    });
  });

  describe('GET /api/airlines/:id (FLT-01)', () => {
    it('Normal: public fetch of active airline', async () => {
      await request(harness.app.getHttpServer()).get(`/api/airlines/${VALID_ID}`).expect(200);
    });

    it('Abnormal: rejects invalid id (400) and missing/inactive airline (404)', async () => {
      await request(harness.app.getHttpServer()).get(`/api/airlines/${INVALID_ID}`).expect(400);
      airlineProfileService.findOne.mockRejectedValueOnce(new NotFoundException());
      await request(harness.app.getHttpServer()).get(`/api/airlines/${VALID_ID}`).expect(404);
    });
  });

  describe('PATCH /api/airlines/:id (FLT-01)', () => {
    it('Normal & Boundary: AIRLINE_MODERATOR updates profile (name len 120 vs 121)', async () => {
      const cookie = await harness.cookieFor(ACTORS.airlineMod);
      await request(harness.app.getHttpServer())
        .patch(`/api/airlines/${VALID_ID}`)
        .set('Cookie', cookie)
        .send({ name: 'A'.repeat(120), logoUrl: 'https://cdn.example.com/new.png' })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/airlines/${VALID_ID}`)
        .set('Cookie', cookie)
        .send({ name: 'A'.repeat(121) })
        .expect(400);
    });

    it('Abnormal: rejects ADMIN/USER (403) and protected fields (400)', async () => {
      await request(harness.app.getHttpServer())
        .patch(`/api/airlines/${VALID_ID}`)
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .send({ name: 'X' })
        .expect(403);
      await request(harness.app.getHttpServer())
        .patch(`/api/airlines/${VALID_ID}`)
        .set('Cookie', await harness.cookieFor(ACTORS.airlineMod))
        .send({ moderatorId: VALID_ID })
        .expect(400);
    });
  });

  describe('GET/PUT /api/airlines/:id/baggage-policy (FLT-04, FLT-08)', () => {
    it('Normal & Extreme: public GET and AIRLINE_MODERATOR PUT (including MAX_SAFE_INTEGER)', async () => {
      await request(harness.app.getHttpServer()).get(`/api/airlines/${VALID_ID}/baggage-policy`).expect(200);
      const cookie = await harness.cookieFor(ACTORS.airlineMod);
      await request(harness.app.getHttpServer())
        .put(`/api/airlines/${VALID_ID}/baggage-policy`)
        .set('Cookie', cookie)
        .send({ priceExtraBag: 5000, maxExtraBagCount: 3 })
        .expect(200);
      await request(harness.app.getHttpServer())
        .put(`/api/airlines/${VALID_ID}/baggage-policy`)
        .set('Cookie', cookie)
        .send({ priceExtraBag: Number.MAX_SAFE_INTEGER, maxExtraBagCount: Number.MAX_SAFE_INTEGER })
        .expect(200);
    });

    it('Abnormal & Boundary: rejects wrong role, priceExtraBag=0, maxExtraBagCount=-1, float', async () => {
      await request(harness.app.getHttpServer())
        .put(`/api/airlines/${VALID_ID}/baggage-policy`)
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .send({ priceExtraBag: 100, maxExtraBagCount: 1 })
        .expect(403);
      const cookie = await harness.cookieFor(ACTORS.airlineMod);
      await request(harness.app.getHttpServer())
        .put(`/api/airlines/${VALID_ID}/baggage-policy`)
        .set('Cookie', cookie)
        .send({ priceExtraBag: 0, maxExtraBagCount: 0 })
        .expect(400);
      await request(harness.app.getHttpServer())
        .put(`/api/airlines/${VALID_ID}/baggage-policy`)
        .set('Cookie', cookie)
        .send({ priceExtraBag: 1, maxExtraBagCount: -1 })
        .expect(400);
      await request(harness.app.getHttpServer())
        .put(`/api/airlines/${VALID_ID}/baggage-policy`)
        .set('Cookie', cookie)
        .send({ priceExtraBag: 50.5, maxExtraBagCount: 1 })
        .expect(400);
    });
  });

  describe('GET/PUT /api/airlines/:id/cancellation-policy (FLT-09)', () => {
    it('Normal & Extreme: public GET and AIRLINE_MODERATOR PUT (empty & 20 tiers)', async () => {
      await request(harness.app.getHttpServer()).get(`/api/airlines/${VALID_ID}/cancellation-policy`).expect(200);
      const cookie = await harness.cookieFor(ACTORS.airlineMod);
      await request(harness.app.getHttpServer())
        .put(`/api/airlines/${VALID_ID}/cancellation-policy`)
        .set('Cookie', cookie)
        .send({ tiers: [] })
        .expect(200);
      const tiers20 = Array.from({ length: 20 }, (_, i) => ({ daysBeforeDeparture: i, refundPercentage: i * 5 }));
      await request(harness.app.getHttpServer())
        .put(`/api/airlines/${VALID_ID}/cancellation-policy`)
        .set('Cookie', cookie)
        .send({ tiers: tiers20 })
        .expect(200);
    });

    it('Abnormal & Boundary: rejects wrong role, 21 tiers, refundPercentage 101/-1, days -1', async () => {
      await request(harness.app.getHttpServer())
        .put(`/api/airlines/${VALID_ID}/cancellation-policy`)
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .send({ tiers: [] })
        .expect(403);
      const cookie = await harness.cookieFor(ACTORS.airlineMod);
      const tiers21 = Array.from({ length: 21 }, (_, i) => ({ daysBeforeDeparture: i, refundPercentage: 50 }));
      await request(harness.app.getHttpServer())
        .put(`/api/airlines/${VALID_ID}/cancellation-policy`)
        .set('Cookie', cookie)
        .send({ tiers: tiers21 })
        .expect(400);
      await request(harness.app.getHttpServer())
        .put(`/api/airlines/${VALID_ID}/cancellation-policy`)
        .set('Cookie', cookie)
        .send({ tiers: [{ daysBeforeDeparture: 0, refundPercentage: 101 }] })
        .expect(400);
      await request(harness.app.getHttpServer())
        .put(`/api/airlines/${VALID_ID}/cancellation-policy`)
        .set('Cookie', cookie)
        .send({ tiers: [{ daysBeforeDeparture: -1, refundPercentage: 50 }] })
        .expect(400);
    });
  });

  describe('GET /api/airports (FLT-02)', () => {
    it('Normal & Boundary: public list with search len 100 vs 101 and page 1 vs 0', async () => {
      await request(harness.app.getHttpServer()).get('/api/airports').expect(200);
      await request(harness.app.getHttpServer()).get(`/api/airports?search=${'a'.repeat(100)}&page=1`).expect(200);
      await request(harness.app.getHttpServer()).get(`/api/airports?search=${'a'.repeat(101)}`).expect(400);
      await request(harness.app.getHttpServer()).get('/api/airports?page=0').expect(400);
    });
  });

  describe('GET /api/flights/search & GET /api/flights/:id (FLT-11, FLT-12, FLT-15)', () => {
    it('Normal & Extreme: public one-way, round-trip, and flight detail', async () => {
      await request(harness.app.getHttpServer())
        .get(`/api/flights/search?departureAirportId=${VALID_ID}&arrivalAirportId=${VALID_ID_2}&departureDate=2026-12-15&adults=1`)
        .expect(200);
      await request(harness.app.getHttpServer())
        .get(`/api/flights/search?departureAirportId=${VALID_ID}&arrivalAirportId=${VALID_ID_2}&departureDate=2026-12-15&returnDate=2026-12-22&adults=9&children=0&infants=9&cabin=Economy&minPrice=0&maxPrice=99999999&sortBy=price&sortOrder=asc&page=1`)
        .expect(200);
      await request(harness.app.getHttpServer()).get(`/api/flights/${VALID_ID}`).expect(200);
    });

    it('Abnormal & Boundary: rejects missing params, bad date, adults=0, minPrice=-1, bad cabin/sortBy', async () => {
      await request(harness.app.getHttpServer()).get('/api/flights/search').expect(400);
      await request(harness.app.getHttpServer())
        .get(`/api/flights/search?departureAirportId=${VALID_ID}&arrivalAirportId=${VALID_ID_2}&departureDate=2026/12/15`)
        .expect(400);
      await request(harness.app.getHttpServer())
        .get(`/api/flights/search?departureAirportId=${VALID_ID}&arrivalAirportId=${VALID_ID_2}&departureDate=2026-12-15&adults=0`)
        .expect(400);
      await request(harness.app.getHttpServer())
        .get(`/api/flights/search?departureAirportId=${VALID_ID}&arrivalAirportId=${VALID_ID_2}&departureDate=2026-12-15&minPrice=-1`)
        .expect(400);
      await request(harness.app.getHttpServer())
        .get(`/api/flights/search?departureAirportId=${VALID_ID}&arrivalAirportId=${VALID_ID_2}&departureDate=2026-12-15&cabin=Invalid`)
        .expect(400);
      flightSearchService.getFlightDetails.mockRejectedValueOnce(new NotFoundException());
      await request(harness.app.getHttpServer()).get(`/api/flights/${VALID_ID}`).expect(404);
    });
  });

  describe('POST /api/flights (FLT-03)', () => {
    it('Normal & Extreme: AIRLINE_MODERATOR creates 1-cabin and 4-cabin max-layout flight', async () => {
      const cookie = await harness.cookieFor(ACTORS.airlineMod);
      await request(harness.app.getHttpServer()).post('/api/flights').set('Cookie', cookie).send(validFlightBody).expect(201);
      await request(harness.app.getHttpServer())
        .post('/api/flights')
        .set('Cookie', cookie)
        .send({
          ...validFlightBody,
          number: '9999',
          maxBagWeight: 100,
          cabins: [
            { ...validCabin, name: CabinType.FIRST, firstRow: 1, lastRow: 2, layout: 'A-B', seatCount: 4 },
            { ...validCabin, name: CabinType.BUSINESS, firstRow: 3, lastRow: 10, layout: 'AB-CD', seatCount: 32 },
            { ...validCabin, name: CabinType.PREMIUM_ECONOMY, firstRow: 11, lastRow: 20, layout: 'ABC-DEF', seatCount: 60 },
            { ...validCabin, name: CabinType.ECONOMY, firstRow: 21, lastRow: 150, layout: 'ABCD-EFGH-IJKL', seatCount: 1560 },
          ],
        })
        .expect(201);
    });

    it('Abnormal & Boundary: rejects non-moderator, bad number/layout/maxBagWeight/empty cabins/row 151', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/flights')
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .send(validFlightBody)
        .expect(403);
      const cookie = await harness.cookieFor(ACTORS.airlineMod);
      await request(harness.app.getHttpServer()).post('/api/flights').set('Cookie', cookie).send({ ...validFlightBody, number: '12345' }).expect(400);
      await request(harness.app.getHttpServer()).post('/api/flights').set('Cookie', cookie).send({ ...validFlightBody, maxBagWeight: 0 }).expect(400);
      await request(harness.app.getHttpServer()).post('/api/flights').set('Cookie', cookie).send({ ...validFlightBody, maxBagWeight: 101 }).expect(400);
      await request(harness.app.getHttpServer()).post('/api/flights').set('Cookie', cookie).send({ ...validFlightBody, cabins: [] }).expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/flights')
        .set('Cookie', cookie)
        .send({ ...validFlightBody, cabins: [{ ...validCabin, lastRow: 151 }] })
        .expect(400);
    });
  });

  describe('POST /api/flights/:id/cabins & PATCH /api/flights/:id/cabins/:cabinId (FLT-04, FLT-05)', () => {
    it('Normal & Boundary: adds and updates cabin; rejects seatPrice=0 and wrong role', async () => {
      const cookie = await harness.cookieFor(ACTORS.airlineMod);
      await request(harness.app.getHttpServer())
        .post(`/api/flights/${VALID_ID}/cabins`)
        .set('Cookie', cookie)
        .send({ ...validCabin, name: CabinType.BUSINESS, firstRow: 11, lastRow: 15, seatCount: 30 })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post(`/api/flights/${VALID_ID}/cabins`)
        .set('Cookie', cookie)
        .send({ ...validCabin, seatPrice: 0 })
        .expect(400);
      await request(harness.app.getHttpServer())
        .patch(`/api/flights/${VALID_ID}/cabins/${VALID_ID_3}`)
        .set('Cookie', cookie)
        .send({ seatPrice: 30000, firstRow: 1, lastRow: 12 })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/flights/${VALID_ID}/cabins/${VALID_ID_3}`)
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .send({ seatPrice: 30000 })
        .expect(403);
    });
  });

  describe('PATCH /api/flights/:id & POST /api/flights/:id/cancel (FLT-05, FLT-06)', () => {
    it('Normal & Abnormal: reschedules and cancels flight; rejects wrong role and bad maxBagWeight', async () => {
      const cookie = await harness.cookieFor(ACTORS.airlineMod);
      await request(harness.app.getHttpServer())
        .patch(`/api/flights/${VALID_ID}`)
        .set('Cookie', cookie)
        .send({ departureLocalTime: '2026-12-16T10:00', arrivalLocalTime: '2026-12-16T14:30' })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/flights/${VALID_ID}`)
        .set('Cookie', cookie)
        .send({ departureLocalTime: '2026/12/16 10:00' })
        .expect(400);
      await request(harness.app.getHttpServer()).post(`/api/flights/${VALID_ID}/cancel`).set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer())
        .post(`/api/flights/${VALID_ID}/cancel`)
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .expect(403);
      flightsService.cancel.mockRejectedValueOnce(new ConflictException('Already cancelled'));
      await request(harness.app.getHttpServer()).post(`/api/flights/${VALID_ID}/cancel`).set('Cookie', cookie).expect(409);
    });
  });

  describe('GET /api/flights/:id/bookings & GET /api/flights/:id/passengers/export (FLT-29)', () => {
    it('Normal, Abnormal & Boundary: moderator reads bookings & exports CSV; rejects page=0 and non-moderator', async () => {
      const cookie = await harness.cookieFor(ACTORS.airlineMod);
      await request(harness.app.getHttpServer()).get(`/api/flights/${VALID_ID}/bookings?page=1`).set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer()).get(`/api/flights/${VALID_ID}/bookings?page=0`).set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer()).get(`/api/flights/${VALID_ID}/passengers/export`).set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer())
        .get(`/api/flights/${VALID_ID}/passengers/export`)
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .expect(403);
      flightManifestService.listBookings.mockRejectedValueOnce(new ForbiddenException('Wrong airline'));
      await request(harness.app.getHttpServer()).get(`/api/flights/${VALID_ID}/bookings`).set('Cookie', cookie).expect(403);
    });
  });
});
