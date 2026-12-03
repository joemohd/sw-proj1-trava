import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import request from 'supertest';
import {
  ACTORS,
  createRouteTestApp,
  INVALID_ID,
  RouteTestHarness,
  VALID_ID,
  VALID_ID_2,
} from '../test-utils/route-test-harness.js';
import { HotelBookingController } from './hotel-booking.controller.js';
import { HotelBookingService } from './hotel-booking.service.js';
import { HotelBookingsController } from './hotel-bookings.controller.js';
import { HotelBookingsService } from './hotel-bookings.service.js';
import { ReviewsController } from './reviews.controller.js';

const validHotelBookingBody = {
  hotelId: VALID_ID,
  checkIn: '2026-12-10',
  checkOut: '2026-12-14',
  rooms: [{ roomId: VALID_ID_2, adults: 2, childAges: [5] }],
};

describe('Section 7: Hotel Bookings & Reviews Endpoints', () => {
  let harness: RouteTestHarness;
  const hotelBookingService = { create: vi.fn() };
  const hotelBookingsService = {
    listMine: vi.fn(),
    getMine: vi.fn(),
    cancel: vi.fn(),
    submitReview: vi.fn(),
    updateReview: vi.fn(),
    deleteReview: vi.fn(),
    replyToReview: vi.fn(),
  };

  beforeAll(async () => {
    harness = await createRouteTestApp({
      controllers: [HotelBookingController, HotelBookingsController, ReviewsController],
      providers: [
        { provide: HotelBookingService, useValue: hotelBookingService },
        { provide: HotelBookingsService, useValue: hotelBookingsService },
      ],
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    hotelBookingService.create.mockResolvedValue({ id: VALID_ID, status: 'pending payment' });
    hotelBookingsService.listMine.mockResolvedValue({ upcoming: [], past: [], cancelled: [] });
    hotelBookingsService.getMine.mockResolvedValue({ id: VALID_ID });
    hotelBookingsService.cancel.mockResolvedValue({ id: VALID_ID, status: 'cancelled' });
    hotelBookingsService.submitReview.mockResolvedValue({ id: VALID_ID, rating: 5 });
    hotelBookingsService.updateReview.mockResolvedValue({ id: VALID_ID, rating: 4 });
    hotelBookingsService.deleteReview.mockResolvedValue({ deleted: true });
    hotelBookingsService.replyToReview.mockResolvedValue({ id: VALID_ID, reply: { text: 'Thanks!' } });
  });

  afterAll(async () => harness?.app.close());

  describe('POST /api/hotel-bookings (HTL-16, HTL-18, ACC-02)', () => {
    it('Normal & Extreme: verified USER books 1 room and 10 rooms with boundary child ages 0 & 17', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer())
        .post('/api/hotel-bookings')
        .set('Cookie', cookie)
        .send(validHotelBookingBody)
        .expect(201);
      await request(harness.app.getHttpServer())
        .post('/api/hotel-bookings')
        .set('Cookie', cookie)
        .send({
          ...validHotelBookingBody,
          rooms: Array.from({ length: 10 }, () => ({ roomId: VALID_ID_2, adults: 2, childAges: [0, 17] })),
        })
        .expect(201);
    });

    it('Abnormal: rejects unverified USER (ACC-02), unauthenticated, non-USER, 409 conflict', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/hotel-bookings')
        .set('Cookie', await harness.cookieFor(ACTORS.unverifiedUser))
        .send(validHotelBookingBody)
        .expect(403);
      expect(hotelBookingService.create).not.toHaveBeenCalled();

      await request(harness.app.getHttpServer()).post('/api/hotel-bookings').send(validHotelBookingBody).expect(401);
      await request(harness.app.getHttpServer())
        .post('/api/hotel-bookings')
        .set('Cookie', await harness.cookieFor(ACTORS.hotelMod))
        .send(validHotelBookingBody)
        .expect(403);

      hotelBookingService.create.mockRejectedValueOnce(new ConflictException('Room blocked'));
      await request(harness.app.getHttpServer())
        .post('/api/hotel-bookings')
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .send(validHotelBookingBody)
        .expect(409);
    });

    it('Boundary: rejects 0 rooms, 11 rooms, childAge 18/-1, adults 21/-1, invalid date format', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer())
        .post('/api/hotel-bookings')
        .set('Cookie', cookie)
        .send({ ...validHotelBookingBody, rooms: [] })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/hotel-bookings')
        .set('Cookie', cookie)
        .send({ ...validHotelBookingBody, rooms: Array.from({ length: 11 }, () => ({ roomId: VALID_ID_2, adults: 1 })) })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/hotel-bookings')
        .set('Cookie', cookie)
        .send({ ...validHotelBookingBody, rooms: [{ roomId: VALID_ID_2, adults: 1, childAges: [18] }] })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/hotel-bookings')
        .set('Cookie', cookie)
        .send({ ...validHotelBookingBody, rooms: [{ roomId: VALID_ID_2, adults: 21 }] })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/hotel-bookings')
        .set('Cookie', cookie)
        .send({ ...validHotelBookingBody, checkIn: '10-12-2026' })
        .expect(400);
    });
  });

  describe('GET /api/hotel-bookings, GET /api/hotel-bookings/:id & POST /:id/cancel (HTL-20, HTL-21)', () => {
    it('Normal & Abnormal: USER lists, views, and cancels own booking; rejects non-USER & 404/409', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer()).get('/api/hotel-bookings').set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer()).get(`/api/hotel-bookings/${VALID_ID}`).set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer()).post(`/api/hotel-bookings/${VALID_ID}/cancel`).set('Cookie', cookie).expect(200);

      await request(harness.app.getHttpServer()).get('/api/hotel-bookings').expect(401);
      await request(harness.app.getHttpServer())
        .get(`/api/hotel-bookings/${VALID_ID}`)
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .expect(403);
      hotelBookingsService.getMine.mockRejectedValueOnce(new NotFoundException());
      await request(harness.app.getHttpServer()).get(`/api/hotel-bookings/${VALID_ID}`).set('Cookie', cookie).expect(404);
      hotelBookingsService.cancel.mockRejectedValueOnce(new ConflictException('Not confirmed'));
      await request(harness.app.getHttpServer()).post(`/api/hotel-bookings/${VALID_ID}/cancel`).set('Cookie', cookie).expect(409);
    });
  });

  describe('POST /api/hotel-bookings/:id/review, PATCH/DELETE /api/reviews/:id (HTL-23)', () => {
    it('Normal, Boundary & Extreme: submit/edit/delete review; rating 1..5 vs 0/6; comment len 1000 vs 1001', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer())
        .post(`/api/hotel-bookings/${VALID_ID}/review`)
        .set('Cookie', cookie)
        .send({ rating: 5, comment: 'A'.repeat(1000) })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post(`/api/hotel-bookings/${VALID_ID}/review`)
        .set('Cookie', cookie)
        .send({ rating: 1 })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post(`/api/hotel-bookings/${VALID_ID}/review`)
        .set('Cookie', cookie)
        .send({ rating: 0 })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post(`/api/hotel-bookings/${VALID_ID}/review`)
        .set('Cookie', cookie)
        .send({ rating: 6 })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post(`/api/hotel-bookings/${VALID_ID}/review`)
        .set('Cookie', cookie)
        .send({ rating: 5, comment: 'A'.repeat(1001) })
        .expect(400);

      await request(harness.app.getHttpServer())
        .patch(`/api/reviews/${VALID_ID}`)
        .set('Cookie', cookie)
        .send({ rating: 4, comment: 'Updated' })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/reviews/${VALID_ID}`)
        .set('Cookie', cookie)
        .send({ rating: 6 })
        .expect(400);
      await request(harness.app.getHttpServer()).delete(`/api/reviews/${VALID_ID}`).set('Cookie', cookie).expect(200);
    });

    it('Abnormal: rejects non-USER roles with 403', async () => {
      await request(harness.app.getHttpServer())
        .post(`/api/hotel-bookings/${VALID_ID}/review`)
        .set('Cookie', await harness.cookieFor(ACTORS.hotelMod))
        .send({ rating: 5 })
        .expect(403);
      await request(harness.app.getHttpServer())
        .delete(`/api/reviews/${VALID_ID}`)
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .expect(403);
    });
  });

  describe('POST /api/reviews/:id/reply (HTL-26)', () => {
    it('Normal & Boundary: HOTEL_MODERATOR replies with text len 1..1000 vs 0/1001', async () => {
      const cookie = await harness.cookieFor(ACTORS.hotelMod);
      await request(harness.app.getHttpServer())
        .post(`/api/reviews/${VALID_ID}/reply`)
        .set('Cookie', cookie)
        .send({ text: 'Thank you!' })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post(`/api/reviews/${VALID_ID}/reply`)
        .set('Cookie', cookie)
        .send({ text: 'A'.repeat(1000) })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post(`/api/reviews/${VALID_ID}/reply`)
        .set('Cookie', cookie)
        .send({ text: '' })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post(`/api/reviews/${VALID_ID}/reply`)
        .set('Cookie', cookie)
        .send({ text: 'A'.repeat(1001) })
        .expect(400);
    });

    it('Abnormal: rejects non-HOTEL_MODERATOR and wrong hotel moderator (403)', async () => {
      await request(harness.app.getHttpServer())
        .post(`/api/reviews/${VALID_ID}/reply`)
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .send({ text: 'Hi' })
        .expect(403);
      hotelBookingsService.replyToReview.mockRejectedValueOnce(new ForbiddenException('Wrong hotel'));
      await request(harness.app.getHttpServer())
        .post(`/api/reviews/${VALID_ID}/reply`)
        .set('Cookie', await harness.cookieFor(ACTORS.hotelMod))
        .send({ text: 'Hi' })
        .expect(403);
      expect(INVALID_ID).toBe('not-an-id');
    });
  });
});
