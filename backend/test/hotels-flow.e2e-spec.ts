import { Types } from 'mongoose';
import request from 'supertest';
import { BookingStatus } from '../src/database/schemas/expense.schema.js';
import { UserRole } from '../src/database/schemas/user.schema.js';
import { bootE2eApp, E2eContext, registerAndVerifyUser } from './e2e-harness.js';

describe('Hotels, Hotel Bookings & Reviews Integration (e2e)', () => {
  let ctx: E2eContext;
  let countryId: string;
  let cityId: string;
  const createdUserIds: string[] = [];
  const createdProviderIds: string[] = [];
  const createdRoomIds: string[] = [];
  const createdBookingIds: string[] = [];

  beforeAll(async () => {
    ctx = await bootE2eApp();
    const eg = await ctx.connection.collection('countries').findOne({ code: 'EG' });
    const cairo = await ctx.connection.collection('cities').findOne({ name: 'Cairo', countryId: eg?._id });
    if (!eg || !cairo) throw new Error('Seeded EG/Cairo reference data missing');
    countryId = eg._id.toString();
    cityId = cairo._id.toString();
  });

  afterAll(async () => {
    if (!ctx) return;
    const userObjIds = createdUserIds.map((id) => new Types.ObjectId(id));
    const provObjIds = createdProviderIds.map((id) => new Types.ObjectId(id));
    const roomObjIds = createdRoomIds.map((id) => new Types.ObjectId(id));
    const bookingObjIds = createdBookingIds.map((id) => new Types.ObjectId(id));

    await Promise.all([
      bookingObjIds.length
        ? ctx.connection.collection('refunds').deleteMany({ bookingId: { $in: bookingObjIds } })
        : Promise.resolve(),
      bookingObjIds.length
        ? ctx.connection.collection('expenses').deleteMany({ _id: { $in: bookingObjIds } })
        : Promise.resolve(),
      roomObjIds.length
        ? ctx.connection.collection('rooms').deleteMany({ _id: { $in: roomObjIds } })
        : Promise.resolve(),
      provObjIds.length
        ? ctx.connection.collection('room_types').deleteMany({ hotelId: { $in: provObjIds } })
        : Promise.resolve(),
      provObjIds.length
        ? ctx.connection.collection('providers').deleteMany({ _id: { $in: provObjIds } })
        : Promise.resolve(),
      userObjIds.length
        ? ctx.connection.collection('notifications').deleteMany({ userId: { $in: userObjIds } })
        : Promise.resolve(),
      userObjIds.length
        ? ctx.connection.collection('refresh_tokens').deleteMany({ userId: { $in: userObjIds } })
        : Promise.resolve(),
      userObjIds.length
        ? ctx.connection.collection('users').deleteMany({ _id: { $in: userObjIds } })
        : Promise.resolve(),
    ]);
    await ctx.close();
  });

  it('runs hotel setup -> rooms/availability -> search -> atomic booking -> payment -> cancel -> completed review & reply', async () => {
    const suffix = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const modEmail = `e2e.htlmod.${suffix}@e2e.test`;

    // 1. Admin creates hotel moderator & hotel
    const modRes = await request(ctx.app.getHttpServer())
      .post('/api/admin/moderators')
      .set('Cookie', ctx.adminCookie)
      .send({
        fullName: 'E2E Hotel Mod',
        emailAddress: modEmail,
        role: UserRole.HOTEL_MODERATOR,
        temporaryPassword: 'TempPass123',
      })
      .expect(201);
    const modId = modRes.body.id as string;
    createdUserIds.push(modId);

    const modLogin = await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ emailAddress: modEmail, password: 'TempPass123', newPassword: 'ModPass456' })
      .expect(200);
    const modCookies = modLogin.headers['set-cookie'] as unknown as string[];

    const hotelRes = await request(ctx.app.getHttpServer())
      .post('/api/hotels')
      .set('Cookie', ctx.adminCookie)
      .send({
        name: `E2E Nile Hotel ${suffix}`,
        address: '10 Corniche El Nil',
        cityId,
        countryId,
        moderatorId: modId,
        starClass: 5,
        amenities: ['WiFi', 'Pool'],
      })
      .expect(201);
    const hotelId = hotelRes.body.id as string;
    createdProviderIds.push(hotelId);

    // 2. Hotel moderator configures policies & creates room with availability
    await request(ctx.app.getHttpServer())
      .put(`/api/hotels/${hotelId}/policies`)
      .set('Cookie', modCookies)
      .send({
        checkInTime: '15:00',
        checkOutTime: '11:00',
        cancellationTiers: [{ daysBeforeCheckIn: 1, refundPercentage: 100 }],
      })
      .expect(200);

    const roomRes = await request(ctx.app.getHttpServer())
      .post(`/api/hotels/${hotelId}/rooms`)
      .set('Cookie', modCookies)
      .send({
        number: 101,
        type: 'Deluxe Suite',
        bedCount: 1,
        maxOccupancy: 3,
        pricePerNight: 15000,
      })
      .expect(201);
    const roomId = roomRes.body.id as string;
    createdRoomIds.push(roomId);

    const checkIn = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const checkOut = new Date(Date.now() + 17 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const availEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const availRes = await request(ctx.app.getHttpServer())
      .post(`/api/hotels/${hotelId}/rooms/${roomId}/availability`)
      .set('Cookie', modCookies)
      .send({ startDate: checkIn, endDate: availEnd });
    if (availRes.status !== 201) {
      throw new Error(`addAvailability failed (${availRes.status}) for hotelId=${hotelId} roomId=${roomId}: ${JSON.stringify(availRes.body)}`);
    }

    // 3. Public search finds the hotel & available room
    const searchRes = await request(ctx.app.getHttpServer())
      .get(`/api/hotels/search?city=Cairo&checkIn=${checkIn}&checkOut=${checkOut}&guests=2`)
      .expect(200);
    expect(searchRes.body.items.some((h: { id: string }) => h.id === hotelId)).toBe(true);

    // 4. Verified user books room -> overlapping booking is rejected with 409
    const traveler = await registerAndVerifyUser(ctx, { prefix: 'htl', countryId });
    const otherTraveler = await registerAndVerifyUser(ctx, { prefix: 'htl2', countryId });
    createdUserIds.push(traveler.id, otherTraveler.id);

    const bookRes = await request(ctx.app.getHttpServer())
      .post('/api/hotel-bookings')
      .set('Cookie', traveler.cookies)
      .send({
        hotelId,
        checkIn,
        checkOut,
        rooms: [{ roomId, adults: 2, childAges: [5] }],
      })
      .expect(201);
    const bookingId = bookRes.body.id as string;
    createdBookingIds.push(bookingId);

    await request(ctx.app.getHttpServer())
      .post('/api/hotel-bookings')
      .set('Cookie', otherTraveler.cookies)
      .send({
        hotelId,
        checkIn,
        checkOut,
        rooms: [{ roomId, adults: 1 }],
      })
      .expect(409);

    // 5. Accept policies & pay -> Confirmed
    await request(ctx.app.getHttpServer())
      .post(`/api/bookings/hotel/${bookingId}/accept-policies`)
      .set('Cookie', traveler.cookies)
      .send({ accepted: true })
      .expect(200);

    const payRes = await request(ctx.app.getHttpServer())
      .post('/api/payments')
      .set('Cookie', traveler.cookies)
      .send({ bookingType: 'hotel', bookingId, testPaymentMethod: 'pm_card_visa' })
      .expect(201);
    expect(payRes.body.bookingStatus).toBe('confirmed');

    // 6. Hotel moderator sees reservation (HTL-22)
    const resList = await request(ctx.app.getHttpServer())
      .get(`/api/hotels/${hotelId}/reservations`)
      .set('Cookie', modCookies)
      .expect(200);
    expect(resList.body.items.some((r: { id: string }) => r.id === bookingId)).toBe(true);

    // 7. Cancel booking -> refund issued (HTL-21)
    const cancelRes = await request(ctx.app.getHttpServer())
      .post(`/api/hotel-bookings/${bookingId}/cancel`)
      .set('Cookie', traveler.cookies)
      .expect(200);
    expect(cancelRes.body.status).toBe('cancelled');

    // 8. Completed stay review & moderator reply (HTL-23, HTL-26)
    const completedBookRes = await request(ctx.app.getHttpServer())
      .post('/api/hotel-bookings')
      .set('Cookie', otherTraveler.cookies)
      .send({
        hotelId,
        checkIn,
        checkOut,
        rooms: [{ roomId, adults: 1 }],
      })
      .expect(201);
    const completedBookingId = completedBookRes.body.id as string;
    createdBookingIds.push(completedBookingId);

    // Mark completed with past startDate so checkout (startDate + nightsCount) is in the past
    const pastIn = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);
    await ctx.connection.collection('expenses').updateOne(
      { _id: new Types.ObjectId(completedBookingId) },
      { $set: { status: BookingStatus.COMPLETED, startDate: pastIn } },
    );

    const reviewRes = await request(ctx.app.getHttpServer())
      .post(`/api/hotel-bookings/${completedBookingId}/review`)
      .set('Cookie', otherTraveler.cookies)
      .send({ rating: 5, comment: 'Wonderful Nile view!' })
      .expect(201);
    const reviewId = reviewRes.body.id as string;

    await request(ctx.app.getHttpServer())
      .patch(`/api/reviews/${reviewId}`)
      .set('Cookie', otherTraveler.cookies)
      .send({ rating: 4, comment: 'Updated comment' })
      .expect(200);

    await request(ctx.app.getHttpServer())
      .post(`/api/reviews/${reviewId}/reply`)
      .set('Cookie', modCookies)
      .send({ text: 'Thank you for visiting!' })
      .expect(201);

    const publicReviews = await request(ctx.app.getHttpServer())
      .get(`/api/hotels/${hotelId}/reviews`)
      .expect(200);
    expect(publicReviews.body.items[0]?.reply?.text).toBe('Thank you for visiting!');

    await request(ctx.app.getHttpServer())
      .delete(`/api/reviews/${reviewId}`)
      .set('Cookie', otherTraveler.cookies)
      .expect(200);
  });
});
