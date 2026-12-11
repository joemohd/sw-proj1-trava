import { Types } from 'mongoose';
import request from 'supertest';
import { UserRole } from '../src/database/schemas/user.schema.js';
import { bootE2eApp, E2eContext } from './e2e-harness.js';

describe('Auth, Users & Admin Integration (e2e)', () => {
  let ctx: E2eContext;
  let countryId: string;
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    ctx = await bootE2eApp();
    const eg = await ctx.connection.collection('countries').findOne({ code: 'EG' });
    if (!eg) {
      throw new Error('Seeded country EG not found');
    }
    countryId = eg._id.toString();
  });

  afterAll(async () => {
    if (!ctx) {
      return;
    }
    const objectIds = createdUserIds.map((id) => new Types.ObjectId(id));
    if (objectIds.length) {
      await Promise.all([
        ctx.connection.collection('refresh_tokens').deleteMany({ userId: { $in: objectIds } }),
        ctx.connection.collection('password_reset_tokens').deleteMany({ userId: { $in: objectIds } }),
        ctx.connection.collection('audit_logs').deleteMany({ targetId: { $in: objectIds } }),
        ctx.connection.collection('notifications').deleteMany({ userId: { $in: objectIds } }),
        ctx.connection.collection('users').deleteMany({ _id: { $in: objectIds } }),
      ]);
    }
    await ctx.close();
  });

  it('registers, verifies email, logs in via httpOnly cookies, refreshes, updates profile, changes password, and logs out', async () => {
    const suffix = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const email = `e2e.auth.${suffix}@e2e.test`;
    const username = `e2e_auth_${suffix}`.slice(0, 30);

    const regRes = await request(ctx.app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'E2E Traveler',
        emailAddress: email,
        username,
        password: 'Password123',
        acceptedTerms: true,
        countryOfOriginId: countryId,
      })
      .expect(201);
    const userId = regRes.body.user.id as string;
    createdUserIds.push(userId);
    expect(regRes.body.user.isVerified).toBe(false);

    const dbUser = await ctx.connection.collection('users').findOne({ _id: new Types.ObjectId(userId) });
    expect(dbUser?.passwordHash).toBeDefined();
    expect(dbUser?.passwordHash).not.toBe('Password123');

    const mail = [...ctx.sentEmails].reverse().find((m) => m.to.toLowerCase() === email.toLowerCase());
    const tokenMatch = mail?.html?.match(/token=([^"&<\s]+)/);
    expect(tokenMatch).toBeTruthy();

    await request(ctx.app.getHttpServer())
      .get(`/api/auth/verify-email?token=${encodeURIComponent(tokenMatch![1])}`)
      .expect(200);

    const loginRes = await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ emailAddress: email, password: 'Password123' })
      .expect(200);
    let cookies = loginRes.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith('access_token=') && c.includes('HttpOnly'))).toBe(true);

    const meRes = await request(ctx.app.getHttpServer()).get('/api/auth/me').set('Cookie', cookies).expect(200);
    expect(meRes.body.id).toBe(userId);
    expect(meRes.body.isVerified).toBe(true);

    const refreshRes = await request(ctx.app.getHttpServer()).post('/api/auth/refresh').set('Cookie', cookies).expect(200);
    const rotatedCookies = refreshRes.headers['set-cookie'] as unknown as string[];
    await request(ctx.app.getHttpServer()).post('/api/auth/refresh').set('Cookie', cookies).expect(401);
    cookies = rotatedCookies;

    const patchRes = await request(ctx.app.getHttpServer())
      .patch('/api/users/me')
      .set('Cookie', cookies)
      .send({ fullName: 'E2E Updated', preferredCurrency: 'eur' })
      .expect(200);
    expect(patchRes.body.preferredCurrency).toBe('EUR');

    await request(ctx.app.getHttpServer())
      .patch('/api/auth/change-password')
      .set('Cookie', cookies)
      .send({ currentPassword: 'Password123', newPassword: 'NewPassword456' })
      .expect(200);

    await request(ctx.app.getHttpServer()).post('/api/auth/logout').set('Cookie', cookies).expect(200);
    await request(ctx.app.getHttpServer()).post('/api/auth/refresh').set('Cookie', cookies).expect(401);

    const reLogin = await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ emailAddress: email, password: 'NewPassword456' })
      .expect(200);
    const activeCookies = reLogin.headers['set-cookie'] as unknown as string[];
    await request(ctx.app.getHttpServer())
      .delete('/api/users/me')
      .set('Cookie', activeCookies)
      .send({ confirm: true })
      .expect(200);

    await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ emailAddress: email, password: 'NewPassword456' })
      .expect(403);
  });

  it('admin creates moderator with mustChangePassword, suspends/reactivates user, and records audit logs', async () => {
    const suffix = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const modEmail = `e2e.mod.${suffix}@e2e.test`;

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
    expect(modRes.body.mustChangePassword).toBe(true);

    const blockedLogin = await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ emailAddress: modEmail, password: 'TempPass123' })
      .expect(403);
    expect(blockedLogin.body.mustChangePassword).toBe(true);

    const okLogin = await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ emailAddress: modEmail, password: 'TempPass123', newPassword: 'ModPass456' })
      .expect(200);
    const modCookies = okLogin.headers['set-cookie'] as unknown as string[];
    await request(ctx.app.getHttpServer()).get('/api/auth/me').set('Cookie', modCookies).expect(200);

    await request(ctx.app.getHttpServer())
      .patch(`/api/admin/accounts/${modId}/suspend`)
      .set('Cookie', ctx.adminCookie)
      .send({ reason: 'E2E audit check' })
      .expect(200);
    await request(ctx.app.getHttpServer()).get('/api/auth/me').set('Cookie', modCookies).expect(403);

    await request(ctx.app.getHttpServer())
      .patch(`/api/admin/accounts/${modId}/reactivate`)
      .set('Cookie', ctx.adminCookie)
      .send({ reason: 'E2E restored' })
      .expect(200);

    const auditRes = await request(ctx.app.getHttpServer())
      .get(`/api/admin/audit-logs?targetId=${modId}`)
      .set('Cookie', ctx.adminCookie)
      .expect(200);
    expect(auditRes.body.items.length).toBeGreaterThanOrEqual(3);
  });
});
