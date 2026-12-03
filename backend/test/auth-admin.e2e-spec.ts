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
    if (!eg) throw new Error('Seeded country EG not found');
    countryId = eg._id.toString();
  });

  afterAll(async () => {
    if (!ctx) return;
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

    // 1. Register (ACC-01)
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

    // Verify password is stored hashed, never plaintext
    const dbUser = await ctx.connection.collection('users').findOne({ _id: new Types.ObjectId(userId) });
    expect(dbUser?.passwordHash).toBeDefined();
    expect(dbUser?.passwordHash).not.toBe('Password123');

    // 2. Verify email from captured email token (ACC-02)
    const mail = [...ctx.sentEmails].reverse().find((m) => m.to.toLowerCase() === email.toLowerCase());
    const tokenMatch = mail?.html?.match(/token=([^"&<\s]+)/);
    expect(tokenMatch).toBeTruthy();

    await request(ctx.app.getHttpServer())
      .get(`/api/auth/verify-email?token=${encodeURIComponent(tokenMatch![1])}`)
      .expect(200);

    // 3. Login -> httpOnly cookies (ACC-04, ACC-19)
    const loginRes = await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ emailAddress: email, password: 'Password123' })
      .expect(200);
    let cookies = loginRes.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith('access_token=') && c.includes('HttpOnly'))).toBe(true);

    // 4. GET /api/auth/me
    const meRes = await request(ctx.app.getHttpServer()).get('/api/auth/me').set('Cookie', cookies).expect(200);
    expect(meRes.body.id).toBe(userId);
    expect(meRes.body.isVerified).toBe(true);

    // 5. Refresh token rotation
    const refreshRes = await request(ctx.app.getHttpServer()).post('/api/auth/refresh').set('Cookie', cookies).expect(200);
    const rotatedCookies = refreshRes.headers['set-cookie'] as unknown as string[];
    // Old refresh token is single-use
    await request(ctx.app.getHttpServer()).post('/api/auth/refresh').set('Cookie', cookies).expect(401);
    cookies = rotatedCookies;

    // 6. Update profile (ACC-09)
    const patchRes = await request(ctx.app.getHttpServer())
      .patch('/api/users/me')
      .set('Cookie', cookies)
      .send({ fullName: 'E2E Updated', preferredCurrency: 'eur' })
      .expect(200);
    expect(patchRes.body.preferredCurrency).toBe('EUR');

    // 7. Change password (ACC-08)
    await request(ctx.app.getHttpServer())
      .patch('/api/auth/change-password')
      .set('Cookie', cookies)
      .send({ currentPassword: 'Password123', newPassword: 'NewPassword456' })
      .expect(200);

    // 8. Logout (ACC-06)
    await request(ctx.app.getHttpServer()).post('/api/auth/logout').set('Cookie', cookies).expect(200);
    await request(ctx.app.getHttpServer()).post('/api/auth/refresh').set('Cookie', cookies).expect(401);

    // 9. Self-deactivate (ACC-12)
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

    // Deactivated user cannot log in
    await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ emailAddress: email, password: 'NewPassword456' })
      .expect(403);
  });

  it('admin creates moderator with mustChangePassword, suspends/reactivates user, and records audit logs', async () => {
    const suffix = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const modEmail = `e2e.mod.${suffix}@e2e.test`;

    // 1. Admin creates moderator (ACC-13)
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

    // 2. First login without newPassword is rejected (403 mustChangePassword)
    const blockedLogin = await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ emailAddress: modEmail, password: 'TempPass123' })
      .expect(403);
    expect(blockedLogin.body.mustChangePassword).toBe(true);

    // 3. First login with newPassword succeeds and clears flag
    const okLogin = await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ emailAddress: modEmail, password: 'TempPass123', newPassword: 'ModPass456' })
      .expect(200);
    const modCookies = okLogin.headers['set-cookie'] as unknown as string[];
    await request(ctx.app.getHttpServer()).get('/api/auth/me').set('Cookie', modCookies).expect(200);

    // 4. Admin suspends & reactivates moderator (ACC-15)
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

    // 5. Audit logs contain actions for this target (GEN-07)
    const auditRes = await request(ctx.app.getHttpServer())
      .get(`/api/admin/audit-logs?targetId=${modId}`)
      .set('Cookie', ctx.adminCookie)
      .expect(200);
    expect(auditRes.body.items.length).toBeGreaterThanOrEqual(3);
  });
});
