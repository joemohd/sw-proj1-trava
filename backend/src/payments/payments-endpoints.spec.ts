import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import request from 'supertest';
import {
  ACTORS,
  createRouteTestApp,
  INVALID_ID,
  RouteTestHarness,
  VALID_ID,
} from '../test-utils/route-test-harness.js';
import {
  BookingPoliciesController,
  PaymentsController,
  PaymentsWebhookController,
  RefundsController,
} from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { RefundsService } from './refunds.service.js';

const VALID_PI = 'pi_3QTestIntent12345';

describe('Section 8: Payments & Refunds Endpoints', () => {
  let harness: RouteTestHarness;
  const paymentsService = {
    create: vi.fn(),
    retry: vi.fn(),
    findOne: vi.fn(),
    handleWebhook: vi.fn(),
    getPolicies: vi.fn(),
    acceptPolicies: vi.fn(),
  };
  const refundsService = { findOneForUser: vi.fn() };

  beforeAll(async () => {
    harness = await createRouteTestApp({
      controllers: [PaymentsController, PaymentsWebhookController, BookingPoliciesController, RefundsController],
      providers: [
        { provide: PaymentsService, useValue: paymentsService },
        { provide: RefundsService, useValue: refundsService },
      ],
      rawBody: true,
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    paymentsService.getPolicies.mockResolvedValue({ bookingType: 'flight', cancellationTiers: [] });
    paymentsService.acceptPolicies.mockResolvedValue({ bookingType: 'flight', policiesAcceptedAt: new Date() });
    paymentsService.create.mockResolvedValue({ paymentIntentId: VALID_PI, clientSecret: 'pi_secret' });
    paymentsService.retry.mockResolvedValue({ paymentIntentId: VALID_PI, status: 'succeeded' });
    paymentsService.findOne.mockResolvedValue({ paymentIntentId: VALID_PI, status: 'succeeded' });
    paymentsService.handleWebhook.mockResolvedValue({ received: true });
    refundsService.findOneForUser.mockResolvedValue({ id: VALID_ID, status: 'Refunded' });
  });

  afterAll(async () => harness?.app.close());

  describe('GET /api/bookings/:type/:id/policies & POST /accept-policies (PAY-02)', () => {
    it('Normal: USER gets and accepts policies for flight & hotel bookings', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer()).get(`/api/bookings/flight/${VALID_ID}/policies`).set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer()).get(`/api/bookings/hotel/${VALID_ID}/policies`).set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer())
        .post(`/api/bookings/flight/${VALID_ID}/accept-policies`)
        .set('Cookie', cookie)
        .send({ accepted: true })
        .expect(200);
    });

    it('Abnormal: rejects unauthenticated, non-USER, bad type/id, accepted=false, 409 expired hold', async () => {
      await request(harness.app.getHttpServer()).get(`/api/bookings/flight/${VALID_ID}/policies`).expect(401);
      await request(harness.app.getHttpServer())
        .post(`/api/bookings/flight/${VALID_ID}/accept-policies`)
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .send({ accepted: true })
        .expect(403);
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer()).get(`/api/bookings/car/${VALID_ID}/policies`).set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer()).get(`/api/bookings/flight/${INVALID_ID}/policies`).set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer())
        .post(`/api/bookings/flight/${VALID_ID}/accept-policies`)
        .set('Cookie', cookie)
        .send({ accepted: false })
        .expect(400);
      paymentsService.acceptPolicies.mockRejectedValueOnce(new ConflictException('Hold expired'));
      await request(harness.app.getHttpServer())
        .post(`/api/bookings/flight/${VALID_ID}/accept-policies`)
        .set('Cookie', cookie)
        .send({ accepted: true })
        .expect(409);
    });
  });

  describe('POST /api/payments, POST /api/payments/:id/retry & GET /api/payments/:id (PAY-01)', () => {
    it('Normal: USER creates, retries, and reads payment status', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer())
        .post('/api/payments')
        .set('Cookie', cookie)
        .send({ bookingType: 'flight', bookingId: VALID_ID, testPaymentMethod: 'pm_card_visa' })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post(`/api/payments/${VALID_PI}/retry`)
        .set('Cookie', cookie)
        .send({ testPaymentMethod: 'pm_card_visa' })
        .expect(200);
      await request(harness.app.getHttpServer()).get(`/api/payments/${VALID_PI}`).set('Cookie', cookie).expect(200);
    });

    it('Abnormal: rejects non-USER, bad bookingType/id, non-pi_ payment id, unknown testPaymentMethod, 409', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/payments')
        .set('Cookie', await harness.cookieFor(ACTORS.hotelMod))
        .send({ bookingType: 'hotel', bookingId: VALID_ID })
        .expect(403);
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer())
        .post('/api/payments')
        .set('Cookie', cookie)
        .send({ bookingType: 'car', bookingId: VALID_ID })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/payments')
        .set('Cookie', cookie)
        .send({ bookingType: 'flight', bookingId: VALID_ID, testPaymentMethod: 'pm_unknown' })
        .expect(400);
      await request(harness.app.getHttpServer()).get('/api/payments/not_a_pi_id').set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer()).post('/api/payments/not_a_pi_id/retry').set('Cookie', cookie).send({}).expect(400);
      paymentsService.create.mockRejectedValueOnce(new ConflictException('Policies not accepted'));
      await request(harness.app.getHttpServer())
        .post('/api/payments')
        .set('Cookie', cookie)
        .send({ bookingType: 'flight', bookingId: VALID_ID })
        .expect(409);
    });
  });

  describe('POST /api/payments/webhook (PAY-01)', () => {
    it('Normal: public webhook accepts Stripe signature and returns { received: true }', async () => {
      const res = await request(harness.app.getHttpServer())
        .post('/api/payments/webhook')
        .set('stripe-signature', 't=123,v1=valid')
        .send({ type: 'payment_intent.succeeded' })
        .expect(200);
      expect(res.body).toEqual({ received: true });
    });

    it('Abnormal: returns 400 when signature is missing or invalid', async () => {
      paymentsService.handleWebhook.mockRejectedValueOnce(new BadRequestException('Invalid signature'));
      await request(harness.app.getHttpServer()).post('/api/payments/webhook').send({ type: 'payment_intent.succeeded' }).expect(400);
    });
  });

  describe('GET /api/refunds/:id (PAY-03)', () => {
    it('Normal & Abnormal: USER reads own refund; rejects unauthenticated, non-USER, bad id, 404', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer()).get(`/api/refunds/${VALID_ID}`).set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer()).get(`/api/refunds/${VALID_ID}`).expect(401);
      await request(harness.app.getHttpServer())
        .get(`/api/refunds/${VALID_ID}`)
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .expect(403);
      await request(harness.app.getHttpServer()).get(`/api/refunds/${INVALID_ID}`).set('Cookie', cookie).expect(400);
      refundsService.findOneForUser.mockRejectedValueOnce(new NotFoundException());
      await request(harness.app.getHttpServer()).get(`/api/refunds/${VALID_ID}`).set('Cookie', cookie).expect(404);
    });
  });
});
