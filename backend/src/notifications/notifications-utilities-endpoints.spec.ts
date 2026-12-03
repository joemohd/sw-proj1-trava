import { NotFoundException } from '@nestjs/common';
import request from 'supertest';
import { UploadController } from '../common/upload/upload.controller.js';
import { UploadService } from '../common/upload/upload.service.js';
import {
  ACTORS,
  createRouteTestApp,
  INVALID_ID,
  RouteTestHarness,
  VALID_ID,
} from '../test-utils/route-test-harness.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';

describe('Section 11: Notifications & Upload Endpoints', () => {
  let harness: RouteTestHarness;
  const notificationsService = {
    listForUser: vi.fn(),
    getUnreadCount: vi.fn(),
    markAllAsRead: vi.fn(),
    markAsRead: vi.fn(),
  };
  const uploadService = { uploadImage: vi.fn() };

  beforeAll(async () => {
    harness = await createRouteTestApp({
      controllers: [NotificationsController, UploadController],
      providers: [
        { provide: NotificationsService, useValue: notificationsService },
        { provide: UploadService, useValue: uploadService },
      ],
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    notificationsService.listForUser.mockResolvedValue({ items: [], page: 1, total: 0 });
    notificationsService.getUnreadCount.mockResolvedValue({ unreadCount: 3 });
    notificationsService.markAllAsRead.mockResolvedValue({ markedReadCount: 3 });
    notificationsService.markAsRead.mockResolvedValue({ id: VALID_ID, isRead: true });
    uploadService.uploadImage.mockResolvedValue({ url: 'https://cdn.example.com/img.jpg', publicId: 'img-1' });
  });

  afterAll(async () => harness?.app.close());

  describe('GET /api/notifications, /unread-count, PATCH /read-all & /:id/read', () => {
    it('Normal: allows any authenticated role', async () => {
      for (const actor of [ACTORS.user, ACTORS.admin, ACTORS.hotelMod, ACTORS.airlineMod]) {
        const cookie = await harness.cookieFor(actor);
        await request(harness.app.getHttpServer()).get('/api/notifications?page=1&unreadOnly=true').set('Cookie', cookie).expect(200);
        await request(harness.app.getHttpServer()).get('/api/notifications/unread-count').set('Cookie', cookie).expect(200);
        await request(harness.app.getHttpServer()).patch('/api/notifications/read-all').set('Cookie', cookie).expect(200);
        await request(harness.app.getHttpServer()).patch(`/api/notifications/${VALID_ID}/read`).set('Cookie', cookie).expect(200);
      }
    });

    it('Abnormal & Boundary: rejects unauthenticated, page=0, invalid type/id, 404', async () => {
      await request(harness.app.getHttpServer()).get('/api/notifications').expect(401);
      await request(harness.app.getHttpServer()).get('/api/notifications/unread-count').expect(401);
      await request(harness.app.getHttpServer()).patch('/api/notifications/read-all').expect(401);
      await request(harness.app.getHttpServer()).patch(`/api/notifications/${VALID_ID}/read`).expect(401);

      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer()).get('/api/notifications?page=0').set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer()).get('/api/notifications?type=invalid_type').set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer()).patch(`/api/notifications/${INVALID_ID}/read`).set('Cookie', cookie).expect(400);
      notificationsService.markAsRead.mockRejectedValueOnce(new NotFoundException());
      await request(harness.app.getHttpServer()).patch(`/api/notifications/${VALID_ID}/read`).set('Cookie', cookie).expect(404);
    });
  });

  describe('POST /api/upload/image', () => {
    it('Normal: uploads valid PNG image for authenticated user', async () => {
      await request(harness.app.getHttpServer())
        .post('/api/upload/image')
        .set('Cookie', await harness.cookieFor(ACTORS.user))
        .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47]), { filename: 'photo.png', contentType: 'image/png' })
        .expect(201);
    });

    it('Abnormal: rejects unauthenticated, missing file, and unsupported MIME type', async () => {
      await request(harness.app.getHttpServer()).post('/api/upload/image').expect(401);
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer()).post('/api/upload/image').set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer())
        .post('/api/upload/image')
        .set('Cookie', cookie)
        .attach('file', Buffer.from('%PDF-1.4'), { filename: 'doc.pdf', contentType: 'application/pdf' })
        .expect(400);
    });
  });
});
