import { Types } from 'mongoose';
import request from 'supertest';
import { CabinType } from '../src/database/schemas/flight.schema.js';
import { UserRole } from '../src/database/schemas/user.schema.js';
import { bootE2eApp, E2eContext, registerAndVerifyUser } from './e2e-harness.js';

describe('Airlines, Flights & Flight Bookings Integration (e2e)', () => {
  let ctx: E2eContext;
  let countryId: string;
  let caiAirportId: string;
  let lhrAirportId: string;
  const createdUserIds: string[] = [];
  const createdProviderIds: string[] = [];
  const createdFlightIds: string[] = [];
  const createdBookingIds: string[] = [];

  beforeAll(async () => {
    ctx = await bootE2eApp();
    const eg = await ctx.connection.collection('countries').findOne({ code: 'EG' });
    const cai = await ctx.connection.collection('airports').findOne({ iataCode: 'CAI' });
    const lhr = await ctx.connection.collection('airports').findOne({ iataCode: 'LHR' });
    if (!eg || !cai || !lhr) throw new Error('Seeded EG/CAI/LHR reference data missing');
    countryId = eg._id.toString();
    caiAirportId = cai._id.toString();
    lhrAirportId = lhr._id.toString();
  });

  afterAll(async () => {
    if (!ctx) return;
    const userObjIds = createdUserIds.map((id) => new Types.ObjectId(id));
    const provObjIds = createdProviderIds.map((id) => new Types.ObjectId(id));
    const flightObjIds = createdFlightIds.map((id) => new Types.ObjectId(id));
    const bookingObjIds = createdBookingIds.map((id) => new Types.ObjectId(id));

    await Promise.all([
      bookingObjIds.length
        ? ctx.connection.collection('refunds').deleteMany({ bookingId: { $in: bookingObjIds } })
        : Promise.resolve(),
      bookingObjIds.length
        ? ctx.connection.collection('expenses').deleteMany({ _id: { $in: bookingObjIds } })
        : Promise.resolve(),
      flightObjIds.length
        ? ctx.connection.collection('flights').deleteMany({ _id: { $in: flightObjIds } })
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
      userObjIds.length
        ? ctx.connection.collection('audit_logs').deleteMany({ targetId: { $in: userObjIds } })
        : Promise.resolve(),
    ]);
    await ctx.close();
  });

  it('runs airline setup -> flight creation -> search -> booking hold -> policy -> payment -> e-ticket -> seat -> cancel -> manifest', async () => {
    const suffix = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const modEmail = `e2e.airmod.${suffix}@e2e.test`;
    const iataCode = `E${String.fromCharCode(65 + Math.floor(Math.random() * 26))}${String.fromCharCode(65 + Math.floor(Math.random() * 26))}`;

    // 1. Admin creates airline moderator & airline
    const modRes = await request(ctx.app.getHttpServer())
      .post('/api/admin/moderators')
      .set('Cookie', ctx.adminCookie)
      .send({
        fullName: 'E2E Airline Mod',
        emailAddress: modEmail,
        role: UserRole.AIRLINE_MODERATOR,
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

    const airlineRes = await request(ctx.app.getHttpServer())
      .post('/api/airlines')
      .set('Cookie', ctx.adminCookie)
      .send({
        name: `E2E Air ${suffix}`,
        iataCode,
        logoUrl: 'https://cdn.example.com/e2e-air.png',
        moderatorId: modId,
      })
      .expect(201);
    const airlineId = airlineRes.body.id as string;
    createdProviderIds.push(airlineId);

    // 2. Airline moderator sets baggage & cancellation policies
    await request(ctx.app.getHttpServer())
      .put(`/api/airlines/${airlineId}/baggage-policy`)
      .set('Cookie', modCookies)
      .send({ priceExtraBag: 3000, maxExtraBagCount: 2 })
      .expect(200);

    await request(ctx.app.getHttpServer())
      .put(`/api/airlines/${airlineId}/cancellation-policy`)
      .set('Cookie', modCookies)
      .send({ tiers: [{ daysBeforeDeparture: 1, refundPercentage: 80 }] })
      .expect(200);

    // 3. Create flight CAI -> LHR (different timezones: Africa/Cairo vs Europe/London)
    const depDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const flightRes = await request(ctx.app.getHttpServer())
      .post('/api/flights')
      .set('Cookie', modCookies)
      .send({
        airlineId,
        number: String(Math.floor(100 + Math.random() * 899)),
        departureAirportId: caiAirportId,
        departureLocalTime: `${depDate}T10:00`,
        arrivalAirportId: lhrAirportId,
        arrivalLocalTime: `${depDate}T14:30`,
        maxBagWeight: 32,
        cabins: [
          {
            name: CabinType.ECONOMY,
            seatPrice: 25000,
            seatCount: 12,
            freeBagCount: 1,
            freeBagWeight: 23,
            firstRow: 1,
            lastRow: 2,
            layout: 'ABC-DEF',
          },
        ],
      })
      .expect(201);
    const flightId = flightRes.body.id as string;
    createdFlightIds.push(flightId);

    // 4. Public search finds the flight with airport-local display
    const searchRes = await request(ctx.app.getHttpServer())
      .get(`/api/flights/search?departureAirportId=${caiAirportId}&arrivalAirportId=${lhrAirportId}&departureDate=${depDate}&adults=1`)
      .expect(200);
    expect(searchRes.body.outbound.items.some((f: { id: string }) => f.id === flightId)).toBe(true);

    // 5. Verified user books & holds flight
    const traveler = await registerAndVerifyUser(ctx, { prefix: 'flt', countryId });
    createdUserIds.push(traveler.id);

    const bookingPayload = {
      segments: [{ flightId, cabinName: CabinType.ECONOMY }],
      passengers: [
        {
          fullName: 'E2E Passenger',
          dateOfBirth: '1990-05-15',
          passportNumber: 'E2E123456',
          extraBagWeights: [20],
        },
      ],
    };

    const bookingRes = await request(ctx.app.getHttpServer())
      .post('/api/flight-bookings/hold')
      .set('Cookie', traveler.cookies)
      .send(bookingPayload)
      .expect(201);
    const bookingId = bookingRes.body.id as string;
    createdBookingIds.push(bookingId);
    expect(bookingRes.body.status).toBe('pending payment');

    // 6. Policies must be accepted before payment (PAY-02)
    await request(ctx.app.getHttpServer())
      .post('/api/payments')
      .set('Cookie', traveler.cookies)
      .send({ bookingType: 'flight', bookingId, testPaymentMethod: 'pm_card_visa' })
      .expect(409);

    await request(ctx.app.getHttpServer())
      .get(`/api/bookings/flight/${bookingId}/policies`)
      .set('Cookie', traveler.cookies)
      .expect(200);
    await request(ctx.app.getHttpServer())
      .post(`/api/bookings/flight/${bookingId}/accept-policies`)
      .set('Cookie', traveler.cookies)
      .send({ accepted: true })
      .expect(200);

    // 7. Complete payment -> Confirmed + reference (PAY-01)
    const payRes = await request(ctx.app.getHttpServer())
      .post('/api/payments')
      .set('Cookie', traveler.cookies)
      .send({ bookingType: 'flight', bookingId, testPaymentMethod: 'pm_card_visa' })
      .expect(201);
    expect(payRes.body.bookingStatus).toBe('confirmed');

    // 8. Download e-ticket PDF & select seat (FLT-23, FLT-28)
    const ticketRes = await request(ctx.app.getHttpServer())
      .get(`/api/flight-bookings/${bookingId}/e-ticket`)
      .set('Cookie', traveler.cookies)
      .expect(200);
    expect(ticketRes.headers['content-type']).toContain('application/pdf');

    await request(ctx.app.getHttpServer())
      .patch(`/api/flight-bookings/${bookingId}/seat`)
      .set('Cookie', traveler.cookies)
      .send({ segmentIndex: 0, passengerIndex: 0, seat: '1A' })
      .expect(200);

    // 9. Airline moderator exports passenger manifest (FLT-29)
    const exportRes = await request(ctx.app.getHttpServer())
      .get(`/api/flights/${flightId}/passengers/export`)
      .set('Cookie', modCookies)
      .expect(200);
    expect(exportRes.text).toContain('E2E Passenger');

    // 10. User cancels booking -> 80% refund (FLT-26, PAY-03)
    const cancelRes = await request(ctx.app.getHttpServer())
      .post(`/api/flight-bookings/${bookingId}/cancel`)
      .set('Cookie', traveler.cookies)
      .expect(200);
    expect(cancelRes.body.booking.status).toBe('cancelled');
    expect(cancelRes.body.refundAmount).toBeGreaterThan(0);

    await request(ctx.app.getHttpServer())
      .get(`/api/refunds/${cancelRes.body.refund.id}`)
      .set('Cookie', traveler.cookies)
      .expect(200);
  });
});
