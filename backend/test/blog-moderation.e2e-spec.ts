import { Types } from 'mongoose';
import request from 'supertest';
import { bootE2eApp, E2eContext, registerAndVerifyUser } from './e2e-harness.js';

interface PostListItem {
  id: string;
}

describe('Blog, Comments, Likes & Content Moderation Integration (e2e)', () => {
  let ctx: E2eContext;
  let countryId: string;
  const createdUserIds: string[] = [];
  const createdPostIds: string[] = [];
  const createdReportIds: string[] = [];

  beforeAll(async () => {
    ctx = await bootE2eApp();
    const eg = await ctx.connection.collection('countries').findOne({ code: 'EG' });
    if (!eg) {
      throw new Error('Seeded EG country missing');
    }
    countryId = eg._id.toString();
  });

  afterAll(async () => {
    if (!ctx) {
      return;
    }
    const userObjIds = createdUserIds.map((id) => new Types.ObjectId(id));
    const postObjIds = createdPostIds.map((id) => new Types.ObjectId(id));
    const reportObjIds = createdReportIds.map((id) => new Types.ObjectId(id));

    const deletions: Promise<unknown>[] = [
      ctx.connection.collection('tags').deleteMany({ name: /^e2etag/ }),
    ];
    if (reportObjIds.length) {
      deletions.push(ctx.connection.collection('reports').deleteMany({ _id: { $in: reportObjIds } }));
    }
    if (postObjIds.length) {
      deletions.push(
        ctx.connection.collection('comments').deleteMany({ postId: { $in: postObjIds } }),
        ctx.connection.collection('post_likes').deleteMany({ postId: { $in: postObjIds } }),
        ctx.connection.collection('blog_posts').deleteMany({ _id: { $in: postObjIds } }),
        ctx.connection.collection('audit_logs').deleteMany({ targetId: { $in: postObjIds } }),
      );
    }
    if (userObjIds.length) {
      deletions.push(
        ctx.connection.collection('refresh_tokens').deleteMany({ userId: { $in: userObjIds } }),
        ctx.connection.collection('users').deleteMany({ _id: { $in: userObjIds } }),
      );
    }

    await Promise.all(deletions);
    await ctx.close();
  });

  it('creates draft -> publishes -> tag/search/author -> comments/likes -> report -> admin hide', async () => {
    const author = await registerAndVerifyUser(ctx, { prefix: 'blg1', countryId });
    const reader = await registerAndVerifyUser(ctx, { prefix: 'blg2', countryId });
    createdUserIds.push(author.id, reader.id);

    const uniqueTag = `e2etag${Date.now()}`;

    const draftRes = await request(ctx.app.getHttpServer())
      .post('/api/posts')
      .set('Cookie', author.cookies)
      .send({ title: 'E2E Cairo Guide', body: 'Detailed Cairo tips.', tags: [uniqueTag], status: 'draft' })
      .expect(201);
    const postId = draftRes.body.id as string;
    createdPostIds.push(postId);

    await request(ctx.app.getHttpServer()).get(`/api/posts/${postId}`).expect(404);

    await request(ctx.app.getHttpServer())
      .patch(`/api/posts/${postId}`)
      .set('Cookie', author.cookies)
      .send({ status: 'published' })
      .expect(200);

    const tagRes = await request(ctx.app.getHttpServer()).get(`/api/tags/${uniqueTag}/posts`).expect(200);
    expect(tagRes.body.items.some((p: PostListItem) => p.id === postId)).toBe(true);

    const authorRes = await request(ctx.app.getHttpServer()).get(`/api/authors/${author.id}`).expect(200);
    expect(authorRes.body.posts.items.some((p: PostListItem) => p.id === postId)).toBe(true);

    const commentRes = await request(ctx.app.getHttpServer())
      .post(`/api/posts/${postId}/comments`)
      .set('Cookie', reader.cookies)
      .send({ text: 'Great post!' })
      .expect(201);
    const commentId = commentRes.body.id as string;

    await request(ctx.app.getHttpServer())
      .patch(`/api/comments/${commentId}`)
      .set('Cookie', reader.cookies)
      .send({ text: 'Updated comment!' })
      .expect(200);

    const likeRes = await request(ctx.app.getHttpServer())
      .post(`/api/posts/${postId}/like`)
      .set('Cookie', reader.cookies)
      .expect(201);
    expect(likeRes.body.likeCount).toBe(1);

    const unlikeRes = await request(ctx.app.getHttpServer())
      .delete(`/api/posts/${postId}/like`)
      .set('Cookie', reader.cookies)
      .expect(200);
    expect(unlikeRes.body.likeCount).toBe(0);

    const reportRes = await request(ctx.app.getHttpServer())
      .post('/api/reports')
      .set('Cookie', reader.cookies)
      .send({ targetType: 'post', targetId: postId, reason: 'E2E spam test' })
      .expect(201);
    const reportId = reportRes.body.id as string;
    createdReportIds.push(reportId);

    await request(ctx.app.getHttpServer())
      .post('/api/reports')
      .set('Cookie', reader.cookies)
      .send({ targetType: 'post', targetId: postId, reason: 'Duplicate report' })
      .expect(409);

    await request(ctx.app.getHttpServer())
      .patch(`/api/admin/reports/${reportId}`)
      .set('Cookie', ctx.adminCookie)
      .send({ action: 'hide', note: 'Hidden by E2E admin' })
      .expect(200);

    await request(ctx.app.getHttpServer()).get(`/api/posts/${postId}`).expect(404);
    await request(ctx.app.getHttpServer()).get(`/api/posts/mine/${postId}`).set('Cookie', author.cookies).expect(200);
  });
});
