import { Types } from 'mongoose';
import request from 'supertest';
import { NotificationType } from '../src/database/schemas/notification.schema.js';
import { NotificationsService } from '../src/notifications/notifications.service.js';
import { bootE2eApp, E2eContext, registerAndVerifyUser } from './e2e-harness.js';

describe('Cross-User Isolation & Notifications Integration (e2e)', () => {
  let ctx: E2eContext;
  let countryId: string;
  const createdUserIds: string[] = [];
  const createdItineraryIds: string[] = [];

  beforeAll(async () => {
    ctx = await bootE2eApp();
    const eg = await ctx.connection.collection('countries').findOne({ code: 'EG' });
    if (!eg) throw new Error('Seeded EG country missing');
    countryId = eg._id.toString();
  });

  afterAll(async () => {
    if (!ctx) return;
    const userObjIds = createdUserIds.map((id) => new Types.ObjectId(id));
    const itinObjIds = createdItineraryIds.map((id) => new Types.ObjectId(id));

    await Promise.all([
      itinObjIds.length
        ? ctx.connection.collection('itineraries').deleteMany({ _id: { $in: itinObjIds } })
        : Promise.resolve(),
      userObjIds.length
        ? ctx.connection.collection('notifications').deleteMany({ userId: { $in: userObjIds } })
        : Promise.resolve(),
      userObjIds.length
        ? ctx.connection.collection('audit_logs').deleteMany({ targetId: { $in: userObjIds } })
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

  it('enforces ACC-11 cross-user isolation on private itineraries', async () => {
    const userA = await registerAndVerifyUser(ctx, { prefix: 'isoA', countryId });
    const userB = await registerAndVerifyUser(ctx, { prefix: 'isoB', countryId });
    createdUserIds.push(userA.id, userB.id);

    const itinRes = await request(ctx.app.getHttpServer())
      .post('/api/itineraries')
      .set('Cookie', userA.cookies)
      .send({ title: 'User A Private Trip', countries: ['EG'], startDate: '2026-12-01' })
      .expect(201);
    const itinId = itinRes.body.id as string;
    createdItineraryIds.push(itinId);

    // User B cannot view, edit, or delete User A's private itinerary
    await request(ctx.app.getHttpServer()).get(`/api/itineraries/${itinId}`).set('Cookie', userB.cookies).expect(404);
    await request(ctx.app.getHttpServer())
      .patch(`/api/itineraries/${itinId}`)
      .set('Cookie', userB.cookies)
      .send({ title: 'Hijacked' })
      .expect(404);
    await request(ctx.app.getHttpServer()).delete(`/api/itineraries/${itinId}`).set('Cookie', userB.cookies).expect(404);
  });

  it('persists notifications and supports list, unread count, mark-one-read, and mark-all-read', async () => {
    const user = await registerAndVerifyUser(ctx, { prefix: 'notif', countryId });
    createdUserIds.push(user.id);

    const notificationsService = ctx.app.get(NotificationsService);
    const n1 = await notificationsService.create({
      userId: user.id,
      type: NotificationType.FLIGHT_SCHEDULE_CHANGED,
      title: 'E2E Flight Rescheduled',
      message: 'Your flight time changed.',
    });
    await notificationsService.create({
      userId: user.id,
      type: NotificationType.BOOKING_CONFIRMED,
      title: 'E2E Booking Confirmed',
      message: 'Your booking is confirmed.',
    });

    const unreadBefore = await request(ctx.app.getHttpServer())
      .get('/api/notifications/unread-count')
      .set('Cookie', user.cookies)
      .expect(200);
    expect(unreadBefore.body.unreadCount).toBe(2);

    const listRes = await request(ctx.app.getHttpServer())
      .get('/api/notifications?unreadOnly=true')
      .set('Cookie', user.cookies)
      .expect(200);
    expect(listRes.body.items.length).toBe(2);

    await request(ctx.app.getHttpServer())
      .patch(`/api/notifications/${n1.id}/read`)
      .set('Cookie', user.cookies)
      .expect(200);

    await request(ctx.app.getHttpServer())
      .patch('/api/notifications/read-all')
      .set('Cookie', user.cookies)
      .expect(200);

    const unreadAfter = await request(ctx.app.getHttpServer())
      .get('/api/notifications/unread-count')
      .set('Cookie', user.cookies)
      .expect(200);
    expect(unreadAfter.body.unreadCount).toBe(0);
  });
});
