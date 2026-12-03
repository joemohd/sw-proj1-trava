import { ForbiddenException, NotFoundException } from '@nestjs/common';
import request from 'supertest';
import {
  ACTORS,
  createRouteTestApp,
  INVALID_ID,
  RouteTestHarness,
  VALID_ID,
  VALID_ID_2,
} from '../test-utils/route-test-harness.js';
import { AuthorsController } from './authors.controller.js';
import { BlogController } from './blog.controller.js';
import { BlogService } from './blog.service.js';
import { CommentsController } from './comments.controller.js';
import { CommentsService } from './comments.service.js';
import { LikesService } from './likes.service.js';
import { PublicBlogService } from './public-blog.service.js';
import { TagsController } from './tags.controller.js';

const validPostBody = {
  title: 'Three days in Cairo',
  body: 'Great trip through Cairo and Giza.',
  tags: ['egypt', 'museums'],
  status: 'published',
};

describe('Section 10: Blog Endpoints', () => {
  let harness: RouteTestHarness;

  const blogService = {
    createPost: vi.fn(),
    listMyPosts: vi.fn(),
    getOwnPost: vi.fn(),
    updatePost: vi.fn(),
    deletePost: vi.fn(),
    addImage: vi.fn(),
    removeImage: vi.fn(),
    attachItinerary: vi.fn(),
  };
  const publicBlogService = {
    listPublished: vi.fn(),
    getPublicPost: vi.fn(),
    getAuthorPage: vi.fn(),
  };
  const commentsService = {
    addComment: vi.fn(),
    updateComment: vi.fn(),
    deleteComment: vi.fn(),
  };
  const likesService = { like: vi.fn(), unlike: vi.fn() };

  beforeAll(async () => {
    harness = await createRouteTestApp({
      controllers: [BlogController, CommentsController, TagsController, AuthorsController],
      providers: [
        { provide: BlogService, useValue: blogService },
        { provide: PublicBlogService, useValue: publicBlogService },
        { provide: CommentsService, useValue: commentsService },
        { provide: LikesService, useValue: likesService },
      ],
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    blogService.createPost.mockResolvedValue({ id: VALID_ID });
    blogService.listMyPosts.mockResolvedValue({ items: [], page: 1, total: 0 });
    blogService.getOwnPost.mockResolvedValue({ id: VALID_ID });
    blogService.updatePost.mockResolvedValue({ id: VALID_ID });
    blogService.deletePost.mockResolvedValue(undefined);
    blogService.addImage.mockResolvedValue({ id: VALID_ID });
    blogService.removeImage.mockResolvedValue({ id: VALID_ID });
    blogService.attachItinerary.mockResolvedValue({ id: VALID_ID });
    publicBlogService.listPublished.mockResolvedValue({ items: [], page: 1, total: 0 });
    publicBlogService.getPublicPost.mockResolvedValue({ id: VALID_ID });
    publicBlogService.getAuthorPage.mockResolvedValue({ id: VALID_ID, posts: { items: [] }, itineraries: { items: [] } });
    commentsService.addComment.mockResolvedValue({ id: VALID_ID_2, text: 'Great tips!' });
    commentsService.updateComment.mockResolvedValue({ id: VALID_ID_2, text: 'Edited' });
    commentsService.deleteComment.mockResolvedValue(undefined);
    likesService.like.mockResolvedValue({ liked: true, likeCount: 1 });
    likesService.unlike.mockResolvedValue({ liked: false, likeCount: 0 });
  });

  afterAll(async () => harness?.app.close());

  describe('POST /api/posts (BLG-01)', () => {
    it('Normal & Extreme: USER creates published post, minimal draft, and max-limit post (200-char title, 5x30-char tags)', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer()).post('/api/posts').set('Cookie', cookie).send(validPostBody).expect(201);
      await request(harness.app.getHttpServer())
        .post('/api/posts')
        .set('Cookie', cookie)
        .send({ title: 'Draft', body: 'Body' })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post('/api/posts')
        .set('Cookie', cookie)
        .send({
          title: 'A'.repeat(200),
          body: 'Paragraph '.repeat(100),
          tags: Array.from({ length: 5 }, (_, i) => `t${i}${'x'.repeat(28)}`),
          status: 'published',
        })
        .expect(201);
    });

    it('Abnormal & Boundary: rejects unauthenticated, non-USER (ADMIN/moderator), title 201, 6 tags, 31-char tag, status=hidden', async () => {
      await request(harness.app.getHttpServer()).post('/api/posts').send(validPostBody).expect(401);
      await request(harness.app.getHttpServer())
        .post('/api/posts')
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .send(validPostBody)
        .expect(403);
      await request(harness.app.getHttpServer())
        .post('/api/posts')
        .set('Cookie', await harness.cookieFor(ACTORS.hotelMod))
        .send(validPostBody)
        .expect(403);

      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer()).post('/api/posts').set('Cookie', cookie).send({ ...validPostBody, title: 'A'.repeat(201) }).expect(400);
      await request(harness.app.getHttpServer()).post('/api/posts').set('Cookie', cookie).send({ ...validPostBody, tags: ['1', '2', '3', '4', '5', '6'] }).expect(400);
      await request(harness.app.getHttpServer()).post('/api/posts').set('Cookie', cookie).send({ ...validPostBody, tags: ['a'.repeat(31)] }).expect(400);
      await request(harness.app.getHttpServer()).post('/api/posts').set('Cookie', cookie).send({ ...validPostBody, status: 'hidden' }).expect(400);
    });
  });

  describe('GET /api/posts, /mine, /mine/:id, /:id, /tags/:tag/posts & /authors/:id (BLG-02, BLG-03, BLG-08, BLG-09, BLG-12)', () => {
    it('Normal & Boundary: public browse/search/detail/tags/author + own posts', async () => {
      await request(harness.app.getHttpServer()).get('/api/posts?q=Cairo&tag=egypt&page=1').expect(200);
      await request(harness.app.getHttpServer()).get(`/api/posts?q=${'a'.repeat(101)}`).expect(400);
      await request(harness.app.getHttpServer()).get(`/api/posts?tag=${'a'.repeat(31)}`).expect(400);
      await request(harness.app.getHttpServer()).get('/api/posts?page=0').expect(400);
      await request(harness.app.getHttpServer()).get(`/api/posts/${VALID_ID}?commentsPage=1`).expect(200);
      await request(harness.app.getHttpServer()).get(`/api/posts/${VALID_ID}?commentsPage=0`).expect(400);
      await request(harness.app.getHttpServer()).get('/api/tags/egypt/posts?page=1').expect(200);
      await request(harness.app.getHttpServer()).get('/api/tags/egypt/posts?page=0').expect(400);
      await request(harness.app.getHttpServer()).get(`/api/authors/${VALID_ID}?postsPage=1&itinerariesPage=1`).expect(200);
      await request(harness.app.getHttpServer()).get(`/api/authors/${VALID_ID}?postsPage=0`).expect(400);

      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer()).get('/api/posts/mine?page=1').set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer()).get(`/api/posts/mine/${VALID_ID}`).set('Cookie', cookie).expect(200);
      await request(harness.app.getHttpServer()).get('/api/posts/mine').expect(401);
      await request(harness.app.getHttpServer())
        .get('/api/posts/mine')
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .expect(403);
    });
  });

  describe('PATCH/DELETE /api/posts/:id, Images & Attach Itinerary (BLG-04, BLG-08, BLG-10, BLG-13)', () => {
    it('Normal, Abnormal & Boundary: edit/delete post, upload/remove image, attach/detach itinerary', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer()).patch(`/api/posts/${VALID_ID}`).set('Cookie', cookie).send({ title: 'Updated' }).expect(200);
      await request(harness.app.getHttpServer()).patch(`/api/posts/${VALID_ID}`).set('Cookie', cookie).send({ title: 'A'.repeat(201) }).expect(400);
      await request(harness.app.getHttpServer())
        .post(`/api/posts/${VALID_ID}/images`)
        .set('Cookie', cookie)
        .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47]), { filename: 'p.png', contentType: 'image/png' })
        .expect(201);
      await request(harness.app.getHttpServer()).post(`/api/posts/${VALID_ID}/images`).set('Cookie', cookie).expect(400);
      await request(harness.app.getHttpServer()).delete(`/api/posts/${VALID_ID}/images/${VALID_ID_2}`).set('Cookie', cookie).expect(200);

      await request(harness.app.getHttpServer())
        .patch(`/api/posts/${VALID_ID}/itinerary`)
        .set('Cookie', cookie)
        .send({ itineraryId: VALID_ID_2 })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/posts/${VALID_ID}/itinerary`)
        .set('Cookie', cookie)
        .send({ itineraryId: null })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/posts/${VALID_ID}/itinerary`)
        .set('Cookie', cookie)
        .send({ itineraryId: INVALID_ID })
        .expect(400);

      await request(harness.app.getHttpServer()).delete(`/api/posts/${VALID_ID}`).set('Cookie', cookie).expect(204);
      await request(harness.app.getHttpServer())
        .delete(`/api/posts/${VALID_ID}`)
        .set('Cookie', await harness.cookieFor(ACTORS.airlineMod))
        .expect(403);
    });
  });

  describe('Comments & Likes (BLG-05, BLG-06, BLG-07)', () => {
    it('Normal, Abnormal & Boundary: add/edit/delete comment (len 1..500 vs 0/501) and like/unlike', async () => {
      const cookie = await harness.cookieFor(ACTORS.user);
      await request(harness.app.getHttpServer())
        .post(`/api/posts/${VALID_ID}/comments`)
        .set('Cookie', cookie)
        .send({ text: 'A'.repeat(500) })
        .expect(201);
      await request(harness.app.getHttpServer())
        .post(`/api/posts/${VALID_ID}/comments`)
        .set('Cookie', cookie)
        .send({ text: 'A'.repeat(501) })
        .expect(400);
      await request(harness.app.getHttpServer())
        .post(`/api/posts/${VALID_ID}/comments`)
        .set('Cookie', cookie)
        .send({ text: '   ' })
        .expect(400);

      await request(harness.app.getHttpServer())
        .patch(`/api/comments/${VALID_ID_2}`)
        .set('Cookie', cookie)
        .send({ text: 'Edited' })
        .expect(200);
      await request(harness.app.getHttpServer())
        .patch(`/api/comments/${VALID_ID_2}`)
        .set('Cookie', cookie)
        .send({ text: 'A'.repeat(501) })
        .expect(400);
      commentsService.updateComment.mockRejectedValueOnce(new ForbiddenException('Not author'));
      await request(harness.app.getHttpServer())
        .patch(`/api/comments/${VALID_ID_2}`)
        .set('Cookie', cookie)
        .send({ text: 'Edited' })
        .expect(403);

      await request(harness.app.getHttpServer()).delete(`/api/comments/${VALID_ID_2}`).set('Cookie', cookie).expect(204);
      await request(harness.app.getHttpServer())
        .delete(`/api/comments/${VALID_ID_2}`)
        .set('Cookie', await harness.cookieFor(ACTORS.admin))
        .expect(403);

      await request(harness.app.getHttpServer()).post(`/api/posts/${VALID_ID}/like`).set('Cookie', cookie).expect(201);
      await request(harness.app.getHttpServer()).delete(`/api/posts/${VALID_ID}/like`).set('Cookie', cookie).expect(200);
      likesService.like.mockRejectedValueOnce(new NotFoundException());
      await request(harness.app.getHttpServer()).post(`/api/posts/${VALID_ID}/like`).set('Cookie', cookie).expect(404);
    });
  });
});
