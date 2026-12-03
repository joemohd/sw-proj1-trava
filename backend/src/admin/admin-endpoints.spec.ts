import { ConflictException, NotFoundException } from '@nestjs/common';
import request from 'supertest';
import { UserRole } from '../database/schemas/user.schema.js';
import {
  ACTORS,
  createRouteTestApp,
  INVALID_ID,
  RouteTestHarness,
  VALID_ID,
} from '../test-utils/route-test-harness.js';
import { AdminModerationController } from './admin-moderation.controller.js';
import { AdminModerationService } from './admin-moderation.service.js';
import { AdminUsersController } from './admin-users.controller.js';
import { AdminService } from './admin.service.js';
import { ReportsController } from './reports.controller.js';

describe('Section 3: Admin & Moderation Endpoints', () => {
  let harness: RouteTestHarness;
  const adminService = {
    resetUserPassword: vi.fn(),
    createModerator: vi.fn(),
    listAccounts: vi.fn(),
    suspendAccount: vi.fn(),
    reactivateAccount: vi.fn(),
    deactivateProvider: vi.fn(),
    reactivateProvider: vi.fn(),
    listBookings: vi.fn(),
  };
  const moderationService = {
    listAuditLogs: vi.fn(),
    listReports: vi.fn(),
    resolveReport: vi.fn(),
    deleteContent: vi.fn(),
    createReport: vi.fn(),
  };

  beforeAll(async () => {
    harness = await createRouteTestApp({
      controllers: [AdminUsersController, AdminModerationController, ReportsController],
      providers: [
        { provide: AdminService, useValue: adminService },
        { provide: AdminModerationService, useValue: moderationService },
      ],
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    adminService.resetUserPassword.mockResolvedValue({ message: 'Reset done' });
    adminService.createModerator.mockResolvedValue({ id: VALID_ID });
    adminService.listAccounts.mockResolvedValue({ items: [], page: 1, total: 0 });
    adminService.suspendAccount.mockResolvedValue({ id: VALID_ID, status: 'suspended' });
    adminService.reactivateAccount.mockResolvedValue({ id: VALID_ID, status: 'active' });
    adminService.deactivateProvider.mockResolvedValue({ id: VALID_ID, status: 'inactive' });
    adminService.reactivateProvider.mockResolvedValue({ id: VALID_ID, status: 'active' });
    adminService.listBookings.mockResolvedValue({ items: [], page: 1, total: 0 });
    moderationService.listAuditLogs.mockResolvedValue({ items: [], page: 1, total: 0 });
    moderationService.listReports.mockResolvedValue({ items: [], page: 1, total: 0 });
    moderationService.resolveReport.mockResolvedValue({ id: VALID_ID, status: 'resolved' });
    moderationService.deleteContent.mockResolvedValue({ deleted: true });
    moderationService.createReport.mockResolvedValue({ id: VALID_ID });
  });

  afterAll(async () => harness?.app.close());

  describe('POST /api/admin/users/:id/reset-password (ACC-07a)', () => {
    it('Normal: ADMIN resets password with valid temporaryPassword', async () => {
      await request(harness.app.getHttpServer())
        .post(`/api/admin/users/${VALID_ID}/reset-password`)
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .send({ temporaryPassword: 'TempPass1' })
        .expect(200);
    });

    it('Abnormal: rejects unauthenticated, non-admin, invalid id, weak password, 404', async () => {
      await request(harness.app.getHttpServer())
        .post(`/api/admin/users/${VALID_ID}/reset-password`)
        .send({ temporaryPassword: 'TempPass1' })
        .expect(401);
      await request(harness.app.getHttpServer())
        .post(`/api/admin/users/${VALID_ID}/reset-password`)
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .send({ temporaryPassword: 'TempPass1' })
        .expect(403);
      await request(harness.app.getHttpServer())
        .post(`/api/admin/users/${INVALID_ID}/reset-password`)
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .send({ temporaryPassword: 'TempPass1' })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post(`/api/admin/users/${VALID_ID}/reset-password`)
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .send({ temporaryPassword: 'weak' })
        .expect(400);
      adminService.resetUserPassword.mockRejectedValueOnce(new NotFoundException());
      await request(harness.app.getHttpServer())
        .post(`/api/admin/users/${VALID_ID}/reset-password`)
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .send({ temporaryPassword: 'TempPass1' })
        .expect(404);
    });

    it('Boundary: temporaryPassword len 8 & 72 vs 7 & 73', async () => {
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer())
        .post(`/api/admin/users/${VALID_ID}/reset-password`)
        .set('Cookie', cookie)
        .send({ temporaryPassword: 'Abcd1234' })
        .expect(200);
      await request(harness.app.getHttpServer())
        .post(`/api/admin/users/${VALID_ID}/reset-password`)
        .set('Cookie', cookie)
        .send({ temporaryPassword: 'Abcd123' })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post(`/api/admin/users/${VALID_ID}/reset-password`)
        .set('Cookie', cookie)
        .send({ temporaryPassword: `${'A'.repeat(72)}1` })
        .expect(400);
    });
  });

  describe('POST /api/admin/moderators (ACC-13)', () => {
    const validMod = {
      fullName: 'Karim Mod',
      emailAddress: 'karim@example.com',
      role: UserRole.HOTEL_MODERATOR,
      temporaryPassword: 'TempPass1',
      providerId: VALID_ID,
    };

    it('Normal: creates hotel or airline moderator (with or without optional fields)', async () => {
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer()).post('/api/admin/moderators').set('Cookie', cookie).send(validMod).expect(201);
      await request(harness.app.getHttpServer())
        .post('/api/admin/moderators')
        .set('Cookie', cookie)
        .send({ fullName: 'Nadia', emailAddress: 'nadia@example.com', role: UserRole.AIRLINE_MODERATOR, temporaryPassword: 'TempPass1' })
        .expect(201);
    });

    it('Abnormal: rejects non-admin, invalid role (admin/user), weak password, 409 duplicate', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/admin/moderators')
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .send(validMod)
        .expect(403);
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer())
        .post('/api/admin/moderators')
        .set('Cookie', cookie)
        .send({ ...validMod, role: UserRole.ADMIN })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/admin/moderators')
        .set('Cookie', cookie)
        .send({ ...validMod, temporaryPassword: 'weak' })
        .expect(400);
      adminService.createModerator.mockRejectedValueOnce(new ConflictException('Duplicate'));
      await request(harness.app.getHttpServer()).post('/api/admin/moderators').set('Cookie', cookie).send(validMod).expect(409);
    });

    it('Boundary & Extreme: fullName len 100 vs 101; username len 3 & 30 vs 2 & 31', async () => {
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer())
        .post('/api/admin/moderators')
        .set('Cookie', cookie)
        .send({ ...validMod, fullName: 'A'.repeat(100), username: 'u'.repeat(30), phoneNumber: '+123456789012345', countryOfOriginId: VALID_ID })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post('/api/admin/moderators')
        .set('Cookie', cookie)
        .send({ ...validMod, fullName: 'A'.repeat(101) })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/admin/moderators')
        .set('Cookie', cookie)
        .send({ ...validMod, username: 'ab' })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/admin/moderators')
        .set('Cookie', cookie)
        .send({ ...validMod, username: 'a'.repeat(31) })
        .expect(400);
    });
  });

  describe('GET /api/admin/accounts (ACC-14)', () => {
    it('Normal & Extreme: lists accounts with filters and high page numbers', async () => {
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer()).get('/api/admin/accounts').set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer())
        .get('/api/admin/accounts?search=sara&role=user&status=active&page=9999')
        .set('Cookie', cookie)
        .expect(200);
    });

    it('Abnormal & Boundary: rejects non-admin, invalid role/status, page=0, search len 101', async () => {
      await request(harness.app.getHttpServer()).get('/api/admin/accounts').expect(401);
      await request(harness.app.getHttpServer())
        .get('/api/admin/accounts')
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .expect(403);
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer()).get('/api/admin/accounts?role=invalid').set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer()).get('/api/admin/accounts?page=0').set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer())
        .get(`/api/admin/accounts?search=${'a'.repeat(101)}`)
        .set('Cookie', cookie)
        .expect(400);
    });
  });

  describe('PATCH /api/admin/accounts/:id/suspend & reactivate (ACC-15, ACC-16)', () => {
    it.each(['suspend', 'reactivate'] as const)('Normal & Boundary: %s account with reason len 1000 vs 1001', async (action) => {
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer())
        .patch(`/api/admin/accounts/${VALID_ID}/${action}`)
        .set('Cookie', cookie)
        .send({ reason: 'A'.repeat(1000) })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/admin/accounts/${VALID_ID}/${action}`)
        .set('Cookie', cookie)
        .send({ reason: 'A'.repeat(1001) })
        .expect(400);
    });

    it.each(['suspend', 'reactivate'] as const)('Abnormal: %s rejects non-admin and invalid id', async (action) => {
      await request(harness.app.getHttpServer())
        .patch(`/api/admin/accounts/${VALID_ID}/${action}`)
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .send({})
        .expect(403);
      await request(harness.app.getHttpServer())
        .patch(`/api/admin/accounts/${INVALID_ID}/${action}`)
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .send({})
        .expect(400);
    });
  });

  describe('PATCH /api/admin/providers/:type/:id/deactivate & reactivate (ACC-15)', () => {
    it.each(['deactivate', 'reactivate'] as const)('Normal: %s hotel/airline (singular & plural)', async (action) => {
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer())
        .patch(`/api/admin/providers/hotel/${VALID_ID}/${action}`)
        .set('Cookie', cookie)
        .send({ reason: 'Maintenance' })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/admin/providers/airlines/${VALID_ID}/${action}`)
        .set('Cookie', cookie)
        .send({})
        .expect(200);
    });

    it.each(['deactivate', 'reactivate'] as const)('Abnormal & Boundary: %s rejects non-admin, invalid type/id, reason len 1001', async (action) => {
      await request(harness.app.getHttpServer())
        .patch(`/api/admin/providers/hotel/${VALID_ID}/${action}`)
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .expect(403);
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer())
        .patch(`/api/admin/providers/car/${VALID_ID}/${action}`)
        .set('Cookie', cookie)
        .expect(400);
      await request(harness.app.getHttpServer())
        .patch(`/api/admin/providers/hotel/${INVALID_ID}/${action}`)
        .set('Cookie', cookie)
        .expect(400);
      await request(harness.app.getHttpServer())
        .patch(`/api/admin/providers/hotel/${VALID_ID}/${action}`)
        .set('Cookie', cookie)
        .send({ reason: 'A'.repeat(1001) })
        .expect(400);
    });
  });

  describe('GET /api/admin/bookings (ACC-17)', () => {
    it('Normal & Extreme: lists bookings with filters and full ISO timestamps', async () => {
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer()).get('/api/admin/bookings').set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer())
        .get('/api/admin/bookings?type=flight&status=confirmed&from=2026-01-01T00:00:00Z&to=2026-12-31T23:59:59Z&page=1')
        .set('Cookie', cookie)
        .expect(200);
    });

    it('Abnormal & Boundary: rejects non-admin, invalid type/status/date, page=0', async () => {
      await request(harness.app.getHttpServer())
        .get('/api/admin/bookings')
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .expect(403);
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer()).get('/api/admin/bookings?type=train').set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer()).get('/api/admin/bookings?from=bad-date').set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer()).get('/api/admin/bookings?page=0').set('Cookie', cookie).expect(400);
    });
  });

  describe('GET /api/admin/audit-logs (GEN-07)', () => {
    it('Normal: lists audit logs with optional filters', async () => {
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer()).get('/api/admin/audit-logs').set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer())
        .get(`/api/admin/audit-logs?adminId=${VALID_ID}&targetId=${VALID_ID}&from=2026-01-01&to=2026-12-31&page=1`)
        .set('Cookie', cookie)
        .expect(200);
    });

    it('Abnormal & Boundary: rejects non-admin, invalid adminId/targetId/page=0', async () => {
      await request(harness.app.getHttpServer())
        .get('/api/admin/audit-logs')
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .expect(403);
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer()).get(`/api/admin/audit-logs?adminId=${INVALID_ID}`).set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer()).get('/api/admin/audit-logs?page=0').set('Cookie', cookie).expect(400);
    });
  });

  describe('POST /api/reports (GEN-09)', () => {
    const validReport = { targetType: 'post', targetId: VALID_ID, reason: 'Contains spam.' };

    it('Normal: USER creates report', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/reports')
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .send(validReport)
        .expect(201);
    });

    it('Abnormal: rejects unauthenticated, non-USER, invalid targetType/targetId, empty reason, 409 duplicate', async () => {
      await request(harness.app.getHttpServer()).post('/api/reports').send(validReport).expect(401);
      await request(harness.app.getHttpServer())
        .post('/api/reports')
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .send(validReport)
        .expect(403);
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer()).post('/api/reports').set('Cookie', cookie).send({ ...validReport, targetType: 'flight' }).expect(400);
      await request(harness.app.getHttpServer()).post('/api/reports').set('Cookie', cookie).send({ ...validReport, targetId: INVALID_ID }).expect(400);
      await request(harness.app.getHttpServer()).post('/api/reports').set('Cookie', cookie).send({ ...validReport, reason: '   ' }).expect(400);
      moderationService.createReport.mockRejectedValueOnce(new ConflictException('Already reported'));
      await request(harness.app.getHttpServer()).post('/api/reports').set('Cookie', cookie).send(validReport).expect(409);
    });

    it('Boundary: reason len 1 & 1000 vs 0 & 1001', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer()).post('/api/reports').set('Cookie', cookie).send({ ...validReport, reason: 'x' }).expect(201);
      await request(harness.app.getHttpServer()).post('/api/reports').set('Cookie', cookie).send({ ...validReport, reason: 'x'.repeat(1000) }).expect(201);
      await request(harness.app.getHttpServer()).post('/api/reports').set('Cookie', cookie).send({ ...validReport, reason: 'x'.repeat(1001) }).expect(400);
    });
  });

  describe('GET /api/admin/reports (GEN-09, GEN-10)', () => {
    it('Normal: ADMIN lists reports', async () => {
      await request(harness.app.getHttpServer())
        .get('/api/admin/reports?status=open&targetType=post&page=1')
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .expect(200);
    });

    it('Abnormal & Boundary: rejects non-admin, invalid status/targetType, page=0', async () => {
      await request(harness.app.getHttpServer())
        .get('/api/admin/reports')
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .expect(403);
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer()).get('/api/admin/reports?status=bad').set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer()).get('/api/admin/reports?page=0').set('Cookie', cookie).expect(400);
    });
  });

  describe('PATCH /api/admin/reports/:id (GEN-10)', () => {
    it('Normal & Boundary: ADMIN resolves report with note len 1000 vs 1001', async () => {
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer())
        .patch(`/api/admin/reports/${VALID_ID}`)
        .set('Cookie', cookie)
        .send({ action: 'hide', note: 'A'.repeat(1000) })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/admin/reports/${VALID_ID}`)
        .set('Cookie', cookie)
        .send({ action: 'hide', note: 'A'.repeat(1001) })
        .expect(400);
    });

    it('Abnormal: rejects non-admin, invalid id, invalid action', async () => {
      await request(harness.app.getHttpServer())
        .patch(`/api/admin/reports/${VALID_ID}`)
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .send({ action: 'dismiss' })
        .expect(403);
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer()).patch(`/api/admin/reports/${INVALID_ID}`).set('Cookie', cookie).send({ action: 'dismiss' }).expect(400);
      await request(harness.app.getHttpServer()).patch(`/api/admin/reports/${VALID_ID}`).set('Cookie', cookie).send({ action: 'ban' }).expect(400);
    });
  });

  describe('DELETE /api/admin/content/:type/:id (GEN-10)', () => {
    it('Normal & Boundary: ADMIN deletes content with reason len 1000 vs 1001', async () => {
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer())
        .delete(`/api/admin/content/post/${VALID_ID}?reason=${'A'.repeat(1000)}`)
        .set('Cookie', cookie)
        .expect(200);
      await request(harness.app.getHttpServer())
        .delete(`/api/admin/content/post/${VALID_ID}?reason=${'A'.repeat(1001)}`)
        .set('Cookie', cookie)
        .expect(400);
    });

    it('Abnormal: rejects non-admin, invalid type, invalid id', async () => {
      await request(harness.app.getHttpServer())
        .delete(`/api/admin/content/post/${VALID_ID}`)
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .expect(403);
      const cookie = await harness.cookieFor(ACTORS.admin);
      await request(harness.app.getHttpServer()).delete(`/api/admin/content/flight/${VALID_ID}`).set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer()).delete(`/api/admin/content/post/${INVALID_ID}`).set('Cookie', cookie).expect(400);
    });
  });
});
