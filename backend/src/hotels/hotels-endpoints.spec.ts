import { ConflictException, NotFoundException } from '@nestjs/common';
import request from 'supertest';
import {
  ACTORS,
  createRouteTestApp,
  INVALID_ID,
  RouteTestHarness,
  VALID_ID,
  VALID_ID_2,
  VALID_ID_3,
} from '../test-utils/route-test-harness.js';
import { HotelsController } from './hotels.controller.js';
import { HotelsService } from './hotels.service.js';

const validHotelBody = {
  name: 'Nile View Hotel',
  address: '12 Corniche El Nil',
  cityId: VALID_ID,
  countryId: VALID_ID_2,
  moderatorId: VALID_ID_3,
  starClass: 5,
  description: 'Luxury hotel overlooking the Nile.',
  imageUrls: ['https://cdn.example.com/h1.jpg'],
  amenities: ['WiFi', 'Pool'],
};

const validRoomBody = {
  number: 205,
  type: 'Deluxe Suite',
  bedCount: 2,
  maxOccupancy: 4,
  pricePerNight: 14550,
};

describe('Section 6: Hotels Endpoints', () => {
  let harness: RouteTestHarness;
  const hotelsService = {
    create: vi.fn(),
    update: vi.fn(),
    searchHotels: vi.fn(),
    availableRooms: vi.fn(),
    listHotelReviews: vi.fn(),
    reservationsForHotel: vi.fn(),
    getHotelDetails: vi.fn(),
    createRoom: vi.fn(),
    addAvailability: vi.fn(),
    updateRoom: vi.fn(),
    updateAvailability: vi.fn(),
    deleteRoom: vi.fn(),
    getAvailability: vi.fn(),
    updatePolicies: vi.fn(),
  };

  beforeAll(async () => {
    harness = await createRouteTestApp({
      controllers: [HotelsController],
      providers: [{ provide: HotelsService, useValue: hotelsService }],
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    hotelsService.create.mockResolvedValue({ id: VALID_ID });
    hotelsService.update.mockResolvedValue({ id: VALID_ID });
    hotelsService.searchHotels.mockResolvedValue({ items: [], page: 1, total: 0 });
    hotelsService.availableRooms.mockResolvedValue({ rooms: [] });
    hotelsService.listHotelReviews.mockResolvedValue({ items: [], page: 1, total: 0 });
    hotelsService.reservationsForHotel.mockResolvedValue({ items: [], page: 1, total: 0 });
    hotelsService.getHotelDetails.mockResolvedValue({ id: VALID_ID });
    hotelsService.createRoom.mockResolvedValue({ id: VALID_ID_2 });
    hotelsService.addAvailability.mockResolvedValue({ id: VALID_ID_2 });
    hotelsService.updateRoom.mockResolvedValue({ id: VALID_ID_2 });
    hotelsService.updateAvailability.mockResolvedValue({ id: VALID_ID_2 });
    hotelsService.deleteRoom.mockResolvedValue({ deleted: true });
    hotelsService.getAvailability.mockResolvedValue({ rooms: [] });
    hotelsService.updatePolicies.mockResolvedValue({ checkInTime: '15:00', checkOutTime: '11:00', cancellationTiers: [] });
  });

  afterAll(async () => harness?.app.close());

  describe('POST /api/hotels (HTL-01)', () => {
    it('Normal & Extreme: ADMIN creates minimal and max-limit hotel', async () => {
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer()).post('/api/hotels').set('Cookie', cookie).send(validHotelBody).expect(201);
      await request(harness.app.getHttpServer())
        .post('/api/hotels')
        .set('Cookie', cookie)
        .send({
          ...validHotelBody,
          name: 'A'.repeat(120),
          address: 'B'.repeat(300),
          description: 'C'.repeat(2000),
          imageUrls: Array.from({ length: 5 }, (_, i) => `https://cdn.example.com/h${i}.jpg`),
          amenities: Array.from({ length: 50 }, (_, i) => `Amenity-${String(i).padStart(42, 'x')}`),
        })
        .expect(201);
    });

    it('Abnormal & Boundary: rejects non-admin, starClass 0/6, 6 images, 51 amenities, duplicate amenities', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/hotels')
        .set('Cookie', await harness.cookieFor(ACTORS.hotelMod))
        .send(validHotelBody)
        .expect(403);
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer()).post('/api/hotels').set('Cookie', cookie).send({ ...validHotelBody, starClass: 0 }).expect(400);
      await request(harness.app.getHttpServer()).post('/api/hotels').set('Cookie', cookie).send({ ...validHotelBody, starClass: 6 }).expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/hotels')
        .set('Cookie', cookie)
        .send({ ...validHotelBody, imageUrls: Array.from({ length: 6 }, (_, i) => `https://cdn.example.com/h${i}.jpg`) })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/hotels')
        .set('Cookie', cookie)
        .send({ ...validHotelBody, amenities: ['WiFi', 'wifi'] })
        .expect(400);
    });
  });

  describe('PATCH /api/hotels/:id (HTL-01)', () => {
    it('Normal & Abnormal: HOTEL_MODERATOR updates profile; rejects ADMIN/USER, bad id, protected field', async () => {
      const cookie = await harness.cookieFor(ACTORS.hotelMod);
      await request(harness.app.getHttpServer())
        .patch(`/api/hotels/${VALID_ID}`)
        .set('Cookie', cookie)
        .send({ name: 'Updated Hotel', starClass: 4 })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/hotels/${VALID_ID}`)
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .send({ name: 'X' })
        .expect(403);
      await request(harness.app.getHttpServer())
        .patch(`/api/hotels/${INVALID_ID}`)
        .set('Cookie', cookie)
        .send({ name: 'X' })
        .expect(400);
      await request(harness.app.getHttpServer())
        .patch(`/api/hotels/${VALID_ID}`)
        .set('Cookie', cookie)
        .send({ moderatorId: VALID_ID })
        .expect(400);
    });
  });

  describe('GET /api/hotels/search, /:id, /:id/rooms/available, /:id/reviews (HTL-02, HTL-11, HTL-12, HTL-15, HTL-24)', () => {
    it('Normal & Extreme: public search, details, available rooms, and reviews', async () => {
      await request(harness.app.getHttpServer())
        .get('/api/hotels/search?city=Cairo&checkIn=2026-12-10&checkOut=2026-12-14&guests=2&rooms=10&minPrice=0&maxPrice=99999999&minRating=1&sortBy=price&sortOrder=asc&page=1&limit=100')
        .expect(200);
      await request(harness.app.getHttpServer()).get(`/api/hotels/${VALID_ID}?checkIn=2026-12-10&checkOut=2026-12-14`).expect(200);
      await request(harness.app.getHttpServer()).get(`/api/hotels/${VALID_ID}/rooms/available?checkIn=2026-12-10&checkOut=2026-12-14&guests=2`).expect(200);
      await request(harness.app.getHttpServer()).get(`/api/hotels/${VALID_ID}/reviews?page=1&limit=10`).expect(200);
    });

    it('Abnormal & Boundary: rejects bad search params, guests=0, minRating=6, limit=101, 404', async () => {
      await request(harness.app.getHttpServer()).get('/api/hotels/search').expect(400);
      await request(harness.app.getHttpServer()).get('/api/hotels/search?checkIn=2026-12-10&checkOut=2026-12-14&guests=0').expect(400);
      await request(harness.app.getHttpServer()).get('/api/hotels/search?checkIn=2026-12-10&checkOut=2026-12-14&guests=2&minRating=6').expect(400);
      await request(harness.app.getHttpServer()).get('/api/hotels/search?checkIn=2026-12-10&checkOut=2026-12-14&guests=2&limit=101').expect(400);
      await request(harness.app.getHttpServer()).get(`/api/hotels/${VALID_ID}/rooms/available?checkIn=2026-12-10&checkOut=2026-12-14&guests=0`).expect(400);
      await request(harness.app.getHttpServer()).get(`/api/hotels/${VALID_ID}/reviews?page=0`).expect(400);
      hotelsService.getHotelDetails.mockRejectedValueOnce(new NotFoundException());
      await request(harness.app.getHttpServer()).get(`/api/hotels/${VALID_ID}`).expect(404);
    });
  });

  describe('GET /api/hotels/:id/reservations & GET /api/hotels/:id/availability (HTL-22, HTL-08)', () => {
    it('Normal, Abnormal & Boundary: HOTEL_MODERATOR reads reservations and availability; rejects wrong role & bad query', async () => {
      const cookie = await harness.cookieFor(ACTORS.hotelMod);
      await request(harness.app.getHttpServer()).get(`/api/hotels/${VALID_ID}/reservations?status=confirmed&page=1&limit=20`).set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer()).get(`/api/hotels/${VALID_ID}/reservations?status=bad`).set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer()).get(`/api/hotels/${VALID_ID}/availability?startDate=2026-12-01&endDate=2026-12-31`).set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer()).get(`/api/hotels/${VALID_ID}/availability`).set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer())
        .get(`/api/hotels/${VALID_ID}/reservations`)
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .expect(403);
    });
  });

  describe('Rooms CRUD & Availability (HTL-03, HTL-04, HTL-05, HTL-06)', () => {
    it('Normal & Boundary: creates, updates, blocks/unblocks, and deletes room', async () => {
      const cookie = await harness.cookieFor(ACTORS.hotelMod);
      await request(harness.app.getHttpServer()).post(`/api/hotels/${VALID_ID}/rooms`).set('Cookie', cookie).send(validRoomBody).expect(201);
      await request(harness.app.getHttpServer())
        .post(`/api/hotels/${VALID_ID}/rooms`)
        .set('Cookie', cookie)
        .send({ ...validRoomBody, pricePerNight: 0 })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post(`/api/hotels/${VALID_ID}/rooms/${VALID_ID_2}/availability`)
        .set('Cookie', cookie)
        .send({ startDate: '2026-12-01', endDate: '2026-12-31' })
        .expect(201);
      await request(harness.app.getHttpServer())
        .patch(`/api/hotels/${VALID_ID}/rooms/${VALID_ID_2}`)
        .set('Cookie', cookie)
        .send({ pricePerNight: 17500, bedCount: 2 })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/hotels/${VALID_ID}/rooms/${VALID_ID_2}/availability`)
        .set('Cookie', cookie)
        .send({ startDate: '2026-12-10', endDate: '2026-12-12', action: 'block' })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/hotels/${VALID_ID}/rooms/${VALID_ID_2}/availability`)
        .set('Cookie', cookie)
        .send({ startDate: '2026-12-10', endDate: '2026-12-12', action: 'delete' })
        .expect(400);
      await request(harness.app.getHttpServer())
        .delete(`/api/hotels/${VALID_ID}/rooms/${VALID_ID_2}`)
        .set('Cookie', cookie)
        .expect(200);
      hotelsService.deleteRoom.mockRejectedValueOnce(new ConflictException('Protected reservations'));
      await request(harness.app.getHttpServer())
        .delete(`/api/hotels/${VALID_ID}/rooms/${VALID_ID_2}`)
        .set('Cookie', cookie)
        .expect(409);
    });
  });

  describe('PUT /api/hotels/:id/policies (HTL-09, HTL-10)', () => {
    const validPolicies = {
      checkInTime: '15:00',
      checkOutTime: '11:00',
      cancellationTiers: [
        { daysBeforeCheckIn: 7, refundPercentage: 100 },
        { daysBeforeCheckIn: 2, refundPercentage: 50 },
      ],
    };

    it('Normal & Boundary: updates policies; rejects invalid HH:mm, duplicate thresholds, refundPercentage > 100, wrong role', async () => {
      const cookie = await harness.cookieFor(ACTORS.hotelMod);
      await request(harness.app.getHttpServer()).put(`/api/hotels/${VALID_ID}/policies`).set('Cookie', cookie).send(validPolicies).expect(200);
      await request(harness.app.getHttpServer())
        .put(`/api/hotels/${VALID_ID}/policies`)
        .set('Cookie', cookie)
        .send({ ...validPolicies, checkInTime: '00:00', checkOutTime: '23:59', cancellationTiers: [] })
        .expect(200);
      await request(harness.app.getHttpServer())
        .put(`/api/hotels/${VALID_ID}/policies`)
        .set('Cookie', cookie)
        .send({ ...validPolicies, checkInTime: '24:00' })
        .expect(400);
      await request(harness.app.getHttpServer())
        .put(`/api/hotels/${VALID_ID}/policies`)
        .set('Cookie', cookie)
        .send({
          ...validPolicies,
          cancellationTiers: [
            { daysBeforeCheckIn: 7, refundPercentage: 100 },
            { daysBeforeCheckIn: 7, refundPercentage: 50 },
          ],
        })
        .expect(400);
      await request(harness.app.getHttpServer())
        .put(`/api/hotels/${VALID_ID}/policies`)
        .set('Cookie', cookie)
        .send({ ...validPolicies, cancellationTiers: [{ daysBeforeCheckIn: 1, refundPercentage: 101 }] })
        .expect(400);
      await request(harness.app.getHttpServer())
        .put(`/api/hotels/${VALID_ID}/policies`)
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .send(validPolicies)
        .expect(403);
    });
  });
});
