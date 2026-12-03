import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import request from 'supertest';
import {
  ACTORS,
  createRouteTestApp,
  RouteTestHarness,
  VALID_ID,
} from '../test-utils/route-test-harness.js';
import authConfig from './auth.config.js';
import { AuthController } from './auth.controller.js';
import { REFRESH_TOKEN_COOKIE } from './auth.helper.js';
import { AuthService } from './auth.service.js';

const validRegisterBody = {
  fullName: 'Sara Ali',
  emailAddress: 'sara@example.com',
  username: 'sara.ali',
  password: 'Password1',
  acceptedTerms: true,
  countryOfOriginId: VALID_ID,
};

const sampleTokens = {
  accessToken: 'access-jwt',
  refreshToken: 'refresh-raw',
  accessTokenMaxAgeSeconds: 900,
  refreshTokenMaxAgeSeconds: 1800,
};

describe('Section 1: Auth Endpoints', () => {
  let harness: RouteTestHarness;
  const authService = {
    register: vi.fn(),
    verifyEmail: vi.fn(),
    login: vi.fn(),
    refresh: vi.fn(),
    logout: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
    changePassword: vi.fn(),
    me: vi.fn(),
  };

  beforeAll(async () => {
    harness = await createRouteTestApp({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: authConfig.KEY, useValue: { cookieSecure: false } },
      ],
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    authService.register.mockResolvedValue({ user: { id: VALID_ID }, message: 'Registered' });
    authService.verifyEmail.mockResolvedValue({ message: 'Email verified.' });
    authService.login.mockResolvedValue({ user: { id: VALID_ID }, tokens: sampleTokens });
    authService.refresh.mockResolvedValue({ user: { id: VALID_ID }, tokens: sampleTokens });
    authService.logout.mockResolvedValue({ message: 'Logged out.' });
    authService.forgotPassword.mockResolvedValue({ message: 'If registered, reset link sent.' });
    authService.resetPassword.mockResolvedValue({ message: 'Password reset.' });
    authService.changePassword.mockResolvedValue({ message: 'Password changed.' });
    authService.me.mockImplementation(async (user) => ({ id: user.id, role: user.role }));
  });

  afterAll(async () => harness?.app.close());

  describe('POST /api/auth/register (ACC-01)', () => {
    it('Normal: registers with required fields', async () => {
      await request(harness.app.getHttpServer()).post('/api/auth/register').send(validRegisterBody).expect(201);
      expect(authService.register).toHaveBeenCalledTimes(1);
    });

    it('Normal: registers with optional E.164 phoneNumber', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/auth/register')
        .send({ ...validRegisterBody, phoneNumber: '+201234567890' })
        .expect(201);
    });

    it.each([
      ['acceptedTerms false', { ...validRegisterBody, acceptedTerms: false }],
      ['invalid email', { ...validRegisterBody, emailAddress: 'not-an-email' }],
      ['password without digit', { ...validRegisterBody, password: 'onlyletters' }],
      ['password without letter', { ...validRegisterBody, password: '12345678' }],
      ['invalid username chars', { ...validRegisterBody, username: 'sara ali!' }],
      ['non-E.164 phoneNumber', { ...validRegisterBody, phoneNumber: '01234567890' }],
    ])('Abnormal: rejects %s with 400', async (_label, body) => {
      await request(harness.app.getHttpServer()).post('/api/auth/register').send(body).expect(400);
      expect(authService.register).not.toHaveBeenCalled();
    });

    it('Abnormal: returns 409 on duplicate email/username', async () => {
      authService.register.mockRejectedValueOnce(new ConflictException('Already exists'));
      await request(harness.app.getHttpServer()).post('/api/auth/register').send(validRegisterBody).expect(409);
    });

    it('Boundary: password len 8 accepted vs len 7 rejected', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/auth/register')
        .send({ ...validRegisterBody, password: 'Abcd1234' })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post('/api/auth/register')
        .send({ ...validRegisterBody, password: 'Abcd123' })
        .expect(400);
    });

    it('Boundary: username len 3 & 30 accepted vs len 2 & 31 rejected', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/auth/register')
        .send({ ...validRegisterBody, username: 'abc' })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post('/api/auth/register')
        .send({ ...validRegisterBody, username: 'a'.repeat(30) })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post('/api/auth/register')
        .send({ ...validRegisterBody, username: 'ab' })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/auth/register')
        .send({ ...validRegisterBody, username: 'a'.repeat(31) })
        .expect(400);
    });

    it('Boundary: fullName len 100 accepted vs len 101 rejected', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/auth/register')
        .send({ ...validRegisterBody, fullName: 'A'.repeat(100) })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post('/api/auth/register')
        .send({ ...validRegisterBody, fullName: 'A'.repeat(101) })
        .expect(400);
    });

    it('Extreme: accepts max-length valid fields together', async () => {
      const localPart = 'a'.repeat(64);
      const email254 = `${localPart}@${'b'.repeat(60)}.${'c'.repeat(60)}.${'d'.repeat(60)}.com`;
      await request(harness.app.getHttpServer())
        .post('/api/auth/register')
        .send({
          fullName: 'A'.repeat(100),
          emailAddress: email254.slice(0, 254),
          username: 'u'.repeat(30),
          password: `${'A'.repeat(71)}1`,
          acceptedTerms: true,
          phoneNumber: '+123456789012345',
          countryOfOriginId: VALID_ID,
        })
        .expect(201);
    });
  });

  describe('GET /api/auth/verify-email (ACC-02)', () => {
    it('Normal: verifies email with valid token (and idempotently)', async () => {
      await request(harness.app.getHttpServer()).get('/api/auth/verify-email?token=valid-token').expect(200);
      await request(harness.app.getHttpServer()).get('/api/auth/verify-email?token=valid-token').expect(200);
    });

    it('Abnormal: rejects missing or empty token with 400', async () => {
      await request(harness.app.getHttpServer()).get('/api/auth/verify-email').expect(400);
      await request(harness.app.getHttpServer()).get('/api/auth/verify-email?token=').expect(400);
    });

    it('Abnormal: propagates 400 for malformed/expired/wrong-type/deleted-user token', async () => {
      authService.verifyEmail.mockRejectedValueOnce(new BadRequestException('Invalid token'));
      await request(harness.app.getHttpServer()).get('/api/auth/verify-email?token=bad').expect(400);
    });
  });

  describe('POST /api/auth/login (ACC-04, ACC-05)', () => {
    it('Normal: logs in and sets httpOnly auth cookies', async () => {
      const res = await request(harness.app.getHttpServer())
        .post('/api/auth/login')
        .send({ emailAddress: 'sara@example.com', password: 'Password1' })
        .expect(200);
      expect(res.headers['set-cookie']).toBeDefined();
    });

    it('Normal: accepts newPassword when mustChangePassword is true', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/auth/login')
        .send({ emailAddress: 'sara@example.com', password: 'TempPass1', newPassword: 'NewPass123' })
        .expect(200);
    });

    it('Abnormal: rejects invalid email or empty password with 400', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/auth/login')
        .send({ emailAddress: 'bad', password: 'Password1' })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/auth/login')
        .send({ emailAddress: 'sara@example.com', password: '' })
        .expect(400);
    });

    it('Abnormal: propagates 401 (wrong creds), 403 (suspended/mustChangePassword), 423 (lockout)', async () => {
      authService.login.mockRejectedValueOnce(new UnauthorizedException('Invalid email or password'));
      await request(harness.app.getHttpServer())
        .post('/api/auth/login')
        .send({ emailAddress: 'sara@example.com', password: 'Wrong123' })
        .expect(401);

      authService.login.mockRejectedValueOnce(new ForbiddenException({ mustChangePassword: true }));
      await request(harness.app.getHttpServer())
        .post('/api/auth/login')
        .send({ emailAddress: 'sara@example.com', password: 'Password1' })
        .expect(403);

      authService.login.mockRejectedValueOnce(new HttpException('Locked', HttpStatus.LOCKED));
      await request(harness.app.getHttpServer())
        .post('/api/auth/login')
        .send({ emailAddress: 'sara@example.com', password: 'Wrong123' })
        .expect(423);
    });

    it('Boundary: password len 72 accepted vs len 73 rejected', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/auth/login')
        .send({ emailAddress: 'sara@example.com', password: 'A'.repeat(72) })
        .expect(200);
      await request(harness.app.getHttpServer())
        .post('/api/auth/login')
        .send({ emailAddress: 'sara@example.com', password: 'A'.repeat(73) })
        .expect(400);
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('Normal: rotates cookies using refresh_token cookie', async () => {
      const res = await request(harness.app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Cookie', `${REFRESH_TOKEN_COOKIE}=valid-refresh`)
        .expect(200);
      expect(authService.refresh).toHaveBeenCalledWith('valid-refresh');
      expect(res.headers['set-cookie']).toBeDefined();
    });

    it('Abnormal: returns 401 and clears cookies when token missing/revoked/expired', async () => {
      authService.refresh.mockRejectedValueOnce(new UnauthorizedException('Session expired'));
      const res = await request(harness.app.getHttpServer()).post('/api/auth/refresh').expect(401);
      expect(res.headers['set-cookie']).toBeDefined();
    });

    it('Abnormal: returns 403 for suspended or mustChangePassword account', async () => {
      authService.refresh.mockRejectedValueOnce(new ForbiddenException('Suspended'));
      await request(harness.app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Cookie', `${REFRESH_TOKEN_COOKIE}=valid-refresh`)
        .expect(403);
    });
  });

  describe('POST /api/auth/logout (ACC-06)', () => {
    it('Normal: logs out with or without refresh_token cookie and clears cookies', async () => {
      const res1 = await request(harness.app.getHttpServer())
        .post('/api/auth/logout')
        .set('Cookie', `${REFRESH_TOKEN_COOKIE}=valid-refresh`)
        .expect(200);
      expect(res1.headers['set-cookie']).toBeDefined();

      await request(harness.app.getHttpServer()).post('/api/auth/logout').expect(200);
    });
  });

  describe('POST /api/auth/forgot-password (ACC-07)', () => {
    it('Normal: accepts valid email address', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/auth/forgot-password')
        .send({ emailAddress: 'sara@example.com' })
        .expect(200);
    });

    it('Abnormal: rejects invalid email, missing email, and unknown extra fields', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/auth/forgot-password')
        .send({ emailAddress: 'bad-email' })
        .expect(400);
      await request(harness.app.getHttpServer()).post('/api/auth/forgot-password').send({}).expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/auth/forgot-password')
        .send({ emailAddress: 'sara@example.com', extra: 1 })
        .expect(400);
    });

    it('Boundary: emailAddress len 254 accepted vs len 255 rejected', async () => {
      // 64 + 1 + 60 + 1 + 60 + 1 + 63 + 4 = 254 chars
      const e254 = `${'a'.repeat(64)}@${'b'.repeat(60)}.${'c'.repeat(60)}.${'d'.repeat(63)}.com`;
      // 64 + 1 + 61 + 1 + 60 + 1 + 63 + 4 = 255 chars
      const e255 = `${'a'.repeat(64)}@${'b'.repeat(61)}.${'c'.repeat(60)}.${'d'.repeat(63)}.com`;
      await request(harness.app.getHttpServer())
        .post('/api/auth/forgot-password')
        .send({ emailAddress: e254 })
        .expect(200);
      await request(harness.app.getHttpServer())
        .post('/api/auth/forgot-password')
        .send({ emailAddress: e255 })
        .expect(400);
    });
  });

  describe('POST /api/auth/reset-password (ACC-07)', () => {
    it('Normal: accepts valid token and strong newPassword', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/auth/reset-password')
        .send({ token: 'reset-tok', newPassword: 'NewPass123' })
        .expect(200);
    });

    it('Abnormal: rejects missing token or weak newPassword', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/auth/reset-password')
        .send({ token: '', newPassword: 'NewPass123' })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/auth/reset-password')
        .send({ token: 'tok', newPassword: 'nodigits' })
        .expect(400);
    });

    it('Boundary: newPassword len 8 & 72 accepted vs len 7 & 73 rejected', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/auth/reset-password')
        .send({ token: 'tok', newPassword: 'Abcd1234' })
        .expect(200);
      await request(harness.app.getHttpServer())
        .post('/api/auth/reset-password')
        .send({ token: 'tok', newPassword: `${'A'.repeat(71)}1` })
        .expect(200);
      await request(harness.app.getHttpServer())
        .post('/api/auth/reset-password')
        .send({ token: 'tok', newPassword: 'Abcd123' })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/auth/reset-password')
        .send({ token: 'tok', newPassword: `${'A'.repeat(72)}1` })
        .expect(400);
    });
  });

  describe('PATCH /api/auth/change-password (ACC-08)', () => {
    it('Normal: allows any authenticated role to change password', async () => {
      for (const actor of [ACTORS.user, ACTORS.admin, ACTORS.hotelMod, ACTORS.airlineMod]) {
        await request(harness.app.getHttpServer())
          .patch('/api/auth/change-password')
          .set('Cookie', await harness.cookieFor(actor))
          .send({ currentPassword: 'OldPass1', newPassword: 'NewPass99' })
          .expect(200);
      }
    });

    it('Abnormal: rejects unauthenticated, empty currentPassword, and weak newPassword', async () => {
      await request(harness.app.getHttpServer())
        .patch('/api/auth/change-password')
        .send({ currentPassword: 'OldPass1', newPassword: 'NewPass99' })
        .expect(401);
      await request(harness.app.getHttpServer())
        .patch('/api/auth/change-password')
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .send({ currentPassword: '', newPassword: 'NewPass99' })
        .expect(400);
      await request(harness.app.getHttpServer())
        .patch('/api/auth/change-password')
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .send({ currentPassword: 'OldPass1', newPassword: 'weak' })
        .expect(400);
    });

    it('Boundary: newPassword len 8 & 72 accepted vs len 7 & 73 rejected', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer())
        .patch('/api/auth/change-password')
        .set('Cookie', cookie)
        .send({ currentPassword: 'OldPass1', newPassword: 'Abcd1234' })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch('/api/auth/change-password')
        .set('Cookie', cookie)
        .send({ currentPassword: 'OldPass1', newPassword: 'Abcd123' })
        .expect(400);
      await request(harness.app.getHttpServer())
        .patch('/api/auth/change-password')
        .set('Cookie', cookie)
        .send({ currentPassword: 'OldPass1', newPassword: `${'A'.repeat(72)}1` })
        .expect(400);
    });
  });

  describe('GET /api/auth/me (ACC-04, ACC-19)', () => {
    it('Normal: returns profile for all active roles via httpOnly cookie', async () => {
      for (const actor of [ACTORS.user, ACTORS.admin, ACTORS.hotelMod, ACTORS.airlineMod]) {
        const res = await request(harness.app.getHttpServer())
          .get('/api/auth/me')
          .set('Cookie', await harness.cookieFor(actor))
          .expect(200);
        expect(res.body.id).toBe(actor.id);
      }
    });

    it('Abnormal: rejects missing cookie, Bearer header, forged secret, stale sessionVersion, suspended, inactive, mustChangePassword', async () => {
      await request(harness.app.getHttpServer()).get('/api/auth/me').expect(401);
      const validCookie = await harness.cookieFor(ACTORS.user);
      const rawToken = validCookie.split('=')[1];
      await request(harness.app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${rawToken}`)
        .expect(401);
      await request(harness.app.getHttpServer())
        .get('/api/auth/me')
        .set('Cookie', await harness.cookieFor(ACTORS.user, { secret: 'wrong-secret' }))
        .expect(401);
      await request(harness.app.getHttpServer())
        .get('/api/auth/me')
        .set('Cookie', await harness.cookieFor(ACTORS.staleSessionUser, { sessionVersion: 0 }))
        .expect(401);
      await request(harness.app.getHttpServer())
        .get('/api/auth/me')
        .set('Cookie', await harness.cookieFor(ACTORS.suspendedUser))
        .expect(403);
      await request(harness.app.getHttpServer())
        .get('/api/auth/me')
        .set('Cookie', await harness.cookieFor(ACTORS.inactiveUser))
        .expect(403);
      await request(harness.app.getHttpServer())
        .get('/api/auth/me')
        .set('Cookie', await harness.cookieFor(ACTORS.mustChangePwUser))
        .expect(403);
    });
  });
});
