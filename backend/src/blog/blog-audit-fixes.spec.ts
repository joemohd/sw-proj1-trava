import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { PostStatus } from '../database/schemas/blog-post.schema.js';
import { UserActivityStatus, UserRole } from '../database/schemas/user.schema.js';
import { CommentsService } from './comments.service.js';
import { PublicBlogService } from './public-blog.service.js';

function queryChain<T>(result: T) {
  const chain = {
    sort: vi.fn(() => chain),
    skip: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    populate: vi.fn(() => chain),
    select: vi.fn(() => chain),
    lean: vi.fn(() => chain),
    exec: vi.fn().mockResolvedValue(result),
  };
  return chain;
}

describe('Blog audit fixes (GEN-10, BLG-05, BLG-06)', () => {
  it('CommentsService.listForPost excludes hidden comments for public viewers and keeps them for admins/authors', async () => {
    const postId = new Types.ObjectId();
    const authorId = new Types.ObjectId();
    const commentModel = {
      countDocuments: vi.fn(() => ({ exec: vi.fn().mockResolvedValue(0) })),
      find: vi.fn(() => queryChain([])),
    };
    const service = new CommentsService(commentModel as never, {} as never, {} as never);

    await service.listForPost(postId, 1);
    expect(commentModel.find).toHaveBeenLastCalledWith({ postId, isHidden: { $ne: true } });

    await service.listForPost(postId, 1, { id: authorId.toString(), role: UserRole.USER });
    expect(commentModel.find).toHaveBeenLastCalledWith({
      postId,
      $or: [{ isHidden: { $ne: true } }, { userId: authorId }],
    });

    await service.listForPost(postId, 1, { id: new Types.ObjectId().toString(), role: UserRole.ADMIN });
    expect(commentModel.find).toHaveBeenLastCalledWith({ postId });
  });

  it('PublicBlogService.listPublished filters hidden comments in commentCount and getPublicPost returns liked', async () => {
    const postId = new Types.ObjectId();
    const authorId = new Types.ObjectId();
    const viewerId = new Types.ObjectId();

    const postModel = {
      aggregate: vi.fn(() => ({ exec: vi.fn().mockResolvedValue([{ items: [], total: [] }]) })),
      findOne: vi.fn(() =>
        queryChain({
          _id: postId,
          userId: authorId,
          title: 'Cairo Guide',
          body: 'Walk along the Nile.',
          status: PostStatus.PUBLISHED,
          isHidden: false,
          tagIds: [],
          imageUrls: [],
          itineraryId: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      ),
    };
    const userModel = {
      collection: { name: 'users' },
      findById: vi.fn(() =>
        queryChain({ _id: authorId, fullName: 'Amina', status: UserActivityStatus.ACTIVE }),
      ),
    };
    const tagModel = {
      collection: { name: 'tags' },
      find: vi.fn(() => queryChain([])),
    };
    const likeModel = {
      collection: { name: 'post_likes' },
      countDocuments: vi.fn(() => ({ exec: vi.fn().mockResolvedValue(3) })),
      exists: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ _id: new Types.ObjectId() }) })),
    };
    const commentModel = { collection: { name: 'comments' } };
    const commentsService = {
      listForPost: vi.fn().mockResolvedValue({ items: [], page: 1, pageSize: 10, total: 0, totalPages: 0 }),
    };

    const service = new PublicBlogService(
      postModel as never,
      tagModel as never,
      likeModel as never,
      commentModel as never,
      userModel as never,
      {} as never,
      commentsService as never,
    );

    await service.listPublished({ page: 1 });
    const pipeline = postModel.aggregate.mock.calls[0][0] as Array<Record<string, unknown>>;
    const commentLookup = pipeline.find((stage) => {
      const lookup = stage.$lookup as { as?: string } | undefined;
      return lookup?.as === 'commentStats';
    });
    expect((commentLookup?.$lookup as { pipeline: unknown[] }).pipeline[0]).toEqual({
      $match: { isHidden: { $ne: true } },
    });

    const authedPost = await service.getPublicPost(postId.toString(), 1, {
      id: viewerId.toString(),
      role: UserRole.USER,
    });
    expect(authedPost.liked).toBe(true);

    const guestPost = await service.getPublicPost(postId.toString(), 1);
    expect(guestPost.liked).toBe(false);
  });
});
