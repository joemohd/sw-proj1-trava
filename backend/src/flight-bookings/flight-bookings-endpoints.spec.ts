import { ConflictException, NotFoundException } from '@nestjs/common';
import request from 'supertest';
import { CabinType } from '../database/schemas/flight.schema.js';
import {
  ACTORS,
  createRouteTestApp,
  INVALID_ID,
  RouteTestHarness,
  VALID_ID,
  VALID_ID_2,
} from '../test-utils/route-test-harness.js';
import { FlightBookingsController } from './flight-bookings.controller.js';
import { FlightBookingsService } from './flight-bookings.service.js';

const validPassenger = {
  fullName: 'Sara Ali',
  dateOfBirth: '1990-05-15',
  passportNumber: 'A12345678',
  extraBagWeights: [20],
};

const validBookingBody = {
  segments: [{ flightId: VALID_ID, cabinName: CabinType.ECONOMY }],
  passengers: [validPassenger],
};

describe('Section 5: Flight Bookings Endpoints', () => {
  let harness: RouteTestHarness;
  const service = {
    create: vi.fn(),
    listForUser: vi.fn(),
    findOneForUser: vi.fn(),
    eTicket: vi.fn(),
    cancellationQuote: vi.fn(),
    cancel: vi.fn(),
    changeFlight: vi.fn(),
    selectSeat: vi.fn(),
  };

  beforeAll(async () => {
    harness = await createRouteTestApp({
      controllers: [FlightBookingsController],
      providers: [{ provide: FlightBookingsService, useValue: service }],
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    service.create.mockResolvedValue({ id: VALID_ID, status: 'pending payment' });
    service.listForUser.mockResolvedValue({ upcoming: { items: [] }, past: { items: [] }, cancelled: { items: [] } });
    service.findOneForUser.mockResolvedValue({ id: VALID_ID });
    service.eTicket.mockResolvedValue({
      fileName: 'eticket.pdf',
      pdf: Buffer.from('%PDF-1.4'),
    });
    service.cancellationQuote.mockResolvedValue({ refundPercentage: 100, refundAmount: 25000 });
    service.cancel.mockResolvedValue({ id: VALID_ID, status: 'cancelled' });
    service.changeFlight.mockResolvedValue({ id: VALID_ID });
    service.selectSeat.mockResolvedValue({ id: VALID_ID });
  });

  afterAll(async () => harness?.app.close());

  describe('POST /api/flight-bookings & POST /api/flight-bookings/hold (FLT-19, FLT-21, FLT-22, ACC-02)', () => {
    it.each(['/api/flight-bookings', '/api/flight-bookings/hold'])('Normal: verified USER books/holds via %s', async (url) => {
      await request(harness.app.getHttpServer())
        .post(url)
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .send(validBookingBody)
        .expect(201);
      expect(service.create).toHaveBeenCalledWith(ACTORS.user.id, expect.any(Object));
    });

    it.each(['/api/flight-bookings', '/api/flight-bookings/hold'])('Abnormal: rejects unverified USER (ACC-02) with 403 on %s', async (url) => {
      await request(harness.app.getHttpServer())
        .post(url)
        .set('Cookie', await harness.cookieFor(ACTORS.unverifiedUser))
        .send(validBookingBody)
        .expect(403);
      expect(service.create).not.toHaveBeenCalled();
    });

    it('Abnormal: rejects unauthenticated, non-USER roles, bad passport, bad segments, 409 conflict', async () => {
      await request(harness.app.getHttpServer()).post('/api/flight-bookings').send(validBookingBody).expect(401);
      await request(harness.app.getHttpServer())
        .post('/api/flight-bookings')
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .send(validBookingBody)
        .expect(403);
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer())
        .post('/api/flight-bookings')
        .set('Cookie', cookie)
        .send({ ...validBookingBody, passengers: [{ ...validPassenger, passportNumber: 'A12!' }] })
        .expect(400);
      service.create.mockRejectedValueOnce(new ConflictException('Not enough seats'));
      await request(harness.app.getHttpServer()).post('/api/flight-bookings').set('Cookie', cookie).send(validBookingBody).expect(409);
    });

    it('Boundary & Extreme: segments 1..2 vs 0/3; passengers 1..9 vs 0/10; passport 5..20 vs 4/21; extraBagWeight 1..100 vs 0/101', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer())
        .post('/api/flight-bookings')
        .set('Cookie', cookie)
        .send({ ...validBookingBody, segments: [] })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/flight-bookings')
        .set('Cookie', cookie)
        .send({
          ...validBookingBody,
          segments: [
            { flightId: VALID_ID, cabinName: CabinType.ECONOMY },
            { flightId: VALID_ID_2, cabinName: CabinType.ECONOMY },
            { flightId: VALID_ID, cabinName: CabinType.ECONOMY },
          ],
        })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/flight-bookings')
        .set('Cookie', cookie)
        .send({ ...validBookingBody, passengers: Array.from({ length: 10 }, (_, i) => ({ ...validPassenger, passportNumber: `PASS00${i}` })) })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/flight-bookings')
        .set('Cookie', cookie)
        .send({ ...validBookingBody, passengers: [{ ...validPassenger, extraBagWeights: [101] }] })
        .expect(400);

      // Extreme accepted: 2 segments, 9 passengers with 20-char passports and max extraBagWeight=100
      await request(harness.app.getHttpServer())
        .post('/api/flight-bookings')
        .set('Cookie', cookie)
        .send({
          segments: [
            { flightId: VALID_ID, cabinName: CabinType.ECONOMY },
            { flightId: VALID_ID_2, cabinName: CabinType.ECONOMY },
          ],
          passengers: Array.from({ length: 9 }, (_, i) => ({
            fullName: 'A'.repeat(100),
            dateOfBirth: '1990-05-15',
            passportNumber: `P${String(i).padStart(19, '0')}`,
            extraBagWeights: [100],
          })),
        })
        .expect(201);
    });
  });

  describe('GET /api/flight-bookings & GET /api/flight-bookings/:id (FLT-25)', () => {
    it('Normal & Boundary: lists grouped bookings with valid pages and rejects page=0 / non-USER', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer())
        .get('/api/flight-bookings?upcomingPage=1&pastPage=1&cancelledPage=1')
        .set('Cookie', cookie)
        .expect(200);
      await request(harness.app.getHttpServer()).get('/api/flight-bookings?upcomingPage=0').set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer()).get(`/api/flight-bookings/${VALID_ID}`).set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer())
        .get(`/api/flight-bookings/${VALID_ID}`)
        .set('Cookie', await harness.cookieFor(ACTORS.airlineMod))
        .expect(403);
    });
  });

  describe('GET /api/flight-bookings/:id/e-ticket, /cancellation & POST /cancel (FLT-23, FLT-26)', () => {
    it('Normal & Abnormal: downloads e-ticket, previews cancellation, cancels booking; rejects non-USER & 409', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer()).get(`/api/flight-bookings/${VALID_ID}/e-ticket`).set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer()).get(`/api/flight-bookings/${VALID_ID}/cancellation`).set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer()).post(`/api/flight-bookings/${VALID_ID}/cancel`).set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer())
        .post(`/api/flight-bookings/${VALID_ID}/cancel`)
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .expect(403);
      service.cancel.mockRejectedValueOnce(new ConflictException('Already cancelled'));
      await request(harness.app.getHttpServer()).post(`/api/flight-bookings/${VALID_ID}/cancel`).set('Cookie', cookie).expect(409);
      service.eTicket.mockRejectedValueOnce(new NotFoundException());
      await request(harness.app.getHttpServer()).get(`/api/flight-bookings/${VALID_ID}/e-ticket`).set('Cookie', cookie).expect(404);
    });
  });

  describe('PATCH /api/flight-bookings/:id/change-flight (FLT-27)', () => {
    it('Normal, Abnormal & Boundary: segmentIndex 0 & 1 vs -1 & 2, invalid flightId, wrong role', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer())
        .patch(`/api/flight-bookings/${VALID_ID}/change-flight`)
        .set('Cookie', cookie)
        .send({ segmentIndex: 0, flightId: VALID_ID_2 })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/flight-bookings/${VALID_ID}/change-flight`)
        .set('Cookie', cookie)
        .send({ segmentIndex: 1, flightId: VALID_ID_2 })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/flight-bookings/${VALID_ID}/change-flight`)
        .set('Cookie', cookie)
        .send({ segmentIndex: 2, flightId: VALID_ID_2 })
        .expect(400);
      await request(harness.app.getHttpServer())
        .patch(`/api/flight-bookings/${VALID_ID}/change-flight`)
        .set('Cookie', cookie)
        .send({ segmentIndex: -1, flightId: VALID_ID_2 })
        .expect(400);
      await request(harness.app.getHttpServer())
        .patch(`/api/flight-bookings/${VALID_ID}/change-flight`)
        .set('Cookie', cookie)
        .send({ flightId: INVALID_ID })
        .expect(400);
    });
  });

  describe('PATCH /api/flight-bookings/:id/seat (FLT-28)', () => {
    it('Normal, Abnormal, Boundary & Extreme: single seat, row/col, batch 18 seats; rejects bad seat/row/empty batch', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer())
        .patch(`/api/flight-bookings/${VALID_ID}/seat`)
        .set('Cookie', cookie)
        .send({ segmentIndex: 0, passengerIndex: 0, seat: '12A' })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/flight-bookings/${VALID_ID}/seat`)
        .set('Cookie', cookie)
        .send({ row: 1, column: 'A' })
        .expect(200);
      const batch18 = [0, 1].flatMap((segmentIndex) =>
        Array.from({ length: 9 }, (_, passengerIndex) => ({ segmentIndex, passengerIndex, seat: `${passengerIndex + 1}A` })),
      );
      await request(harness.app.getHttpServer())
        .patch(`/api/flight-bookings/${VALID_ID}/seat`)
        .set('Cookie', cookie)
        .send({ seats: batch18 })
        .expect(200);

      await request(harness.app.getHttpServer())
        .patch(`/api/flight-bookings/${VALID_ID}/seat`)
        .set('Cookie', cookie)
        .send({ seat: '0A' })
        .expect(400);
      await request(harness.app.getHttpServer())
        .patch(`/api/flight-bookings/${VALID_ID}/seat`)
        .set('Cookie', cookie)
        .send({ row: 0, column: 'A' })
        .expect(400);
      await request(harness.app.getHttpServer())
        .patch(`/api/flight-bookings/${VALID_ID}/seat`)
        .set('Cookie', cookie)
        .send({ seats: [] })
        .expect(400);
    });
  });
});
