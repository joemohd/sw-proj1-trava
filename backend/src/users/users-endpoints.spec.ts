import { ConflictException } from '@nestjs/common';
import request from 'supertest';
import authConfig from '../auth/auth.config.js';
import {
  ACTORS,
  createRouteTestApp,
  RouteTestHarness,
} from '../test-utils/route-test-harness.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

describe('Section 2: Users Endpoints', () => {
  let harness: RouteTestHarness;
  const usersService = {
    me: vi.fn(),
    updateMe: vi.fn(),
    deactivateMe: vi.fn(),
  };

  beforeAll(async () => {
    harness = await createRouteTestApp({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: usersService },
        { provide: authConfig.KEY, useValue: { cookieSecure: false } },
      ],
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    usersService.me.mockImplementation(async (user) => ({ id: user.id, role: user.role }));
    usersService.updateMe.mockImplementation(async (_user, dto) => dto);
    usersService.deactivateMe.mockResolvedValue({ message: 'Account deactivated.' });
  });

  afterAll(async () => harness?.app.close());

  describe('GET /api/users/me (ACC-11)', () => {
    it('Normal: returns own profile for any authenticated role', async () => {
      for (const actor of [ACTORS.user, ACTORS.admin, ACTORS.hotelMod, ACTORS.airlineMod]) {
        const res = await request(harness.app.getHttpServer())
          .get('/api/users/me')
          .set('Cookie', await harness.cookieFor(actor))
          .expect(200);
        expect(res.body.id).toBe(actor.id);
      }
    });

    it('Abnormal: rejects unauthenticated, suspended, and inactive users', async () => {
      await request(harness.app.getHttpServer()).get('/api/users/me').expect(401);
      await request(harness.app.getHttpServer())
        .get('/api/users/me')
        .set('Cookie', await harness.cookieFor(ACTORS.suspendedUser))
        .expect(403);
      await request(harness.app.getHttpServer())
        .get('/api/users/me')
        .set('Cookie', await harness.cookieFor(ACTORS.inactiveUser))
        .expect(403);
    });
  });

  describe('PATCH /api/users/me (ACC-09)', () => {
    it('Normal: updates fullName, phoneNumber, and preferredCurrency (uppercased)', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer())
        .patch('/api/users/me')
        .set('Cookie', cookie)
        .send({ fullName: 'Omar Hassan', phoneNumber: '+201001234567', preferredCurrency: 'USD' })
        .expect(200);

      const res = await request(harness.app.getHttpServer())
        .patch('/api/users/me')
        .set('Cookie', cookie)
        .send({ preferredCurrency: 'eur' })
        .expect(200);
      expect(res.body.preferredCurrency).toBe('EUR');
    });

    it.each([
      ['empty fullName', { fullName: '   ' }],
      ['non-E.164 phoneNumber', { phoneNumber: '12345' }],
      ['short currency', { preferredCurrency: 'US' }],
      ['long currency', { preferredCurrency: 'USDD' }],
      ['numeric currency', { preferredCurrency: '123' }],
      ['forbidden role field', { role: 'admin' }],
      ['forbidden status field', { status: 'active' }],
      ['forbidden emailAddress field', { emailAddress: 'x@y.com' }],
    ])('Abnormal: rejects %s with 400', async (_label, body) => {
      await request(harness.app.getHttpServer())
        .patch('/api/users/me')
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .send(body)
        .expect(400);
    });

    it('Abnormal: rejects unauthenticated request with 401', async () => {
      await request(harness.app.getHttpServer()).patch('/api/users/me').send({ fullName: 'Omar' }).expect(401);
    });

    it('Boundary: fullName len 100 vs 101; phoneNumber len 3 & 16 vs 17', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer())
        .patch('/api/users/me')
        .set('Cookie', cookie)
        .send({ fullName: 'A'.repeat(100) })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch('/api/users/me')
        .set('Cookie', cookie)
        .send({ fullName: 'A'.repeat(101) })
        .expect(400);

      await request(harness.app.getHttpServer())
        .patch('/api/users/me')
        .set('Cookie', cookie)
        .send({ phoneNumber: '+12' })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch('/api/users/me')
        .set('Cookie', cookie)
        .send({ phoneNumber: '+123456789012345' })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch('/api/users/me')
        .set('Cookie', cookie)
        .send({ phoneNumber: '+1234567890123456' })
        .expect(400);
    });

    it('Extreme: accepts all 3 editable fields at max valid length', async () => {
      await request(harness.app.getHttpServer())
        .patch('/api/users/me')
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .send({ fullName: 'A'.repeat(100), phoneNumber: '+123456789012345', preferredCurrency: 'USD' })
        .expect(200);
    });
  });

  describe('DELETE /api/users/me (ACC-12)', () => {
    it('Normal: deactivates USER account with confirm=true and clears cookies', async () => {
      const res = await request(harness.app.getHttpServer())
        .delete('/api/users/me')
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .send({ confirm: true })
        .expect(200);
      expect(res.headers['set-cookie']).toBeDefined();
    });

    it('Abnormal: rejects unauthenticated (401) and non-USER roles (403)', async () => {
      await request(harness.app.getHttpServer()).delete('/api/users/me').send({ confirm: true }).expect(401);
      for (const actor of [ACTORS.admin, ACTORS.hotelMod, ACTORS.airlineMod]) {
        await request(harness.app.getHttpServer())
          .delete('/api/users/me')
          .set('Cookie', await harness.cookieFor(actor))
          .send({ confirm: true })
          .expect(403);
      }
    });

    it('Abnormal: rejects confirm=false or missing confirm with 400', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer()).delete('/api/users/me').set('Cookie', cookie).send({ confirm: false }).expect(400);
      await request(harness.app.getHttpServer()).delete('/api/users/me').set('Cookie', cookie).send({}).expect(400);
    });

    it('Abnormal: returns 409 when user has upcoming confirmed booking', async () => {
      usersService.deactivateMe.mockRejectedValueOnce(new ConflictException('Upcoming booking exists'));
      await request(harness.app.getHttpServer())
        .delete('/api/users/me')
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .send({ confirm: true })
        .expect(409);
    });
  });
});
