import { NotFoundException } from '@nestjs/common';
import { isValidObjectId, Model, Types } from 'mongoose';
import { BlogPost, PostStatus } from '../database/schemas/blog-post.schema.js';
import { User, UserActivityStatus } from '../database/schemas/user.schema.js';
import { EXCERPT_LENGTH, PAGE_SIZE } from './blog.constants.js';

export const DELETED_USER_NAME = 'Deleted user';

export function toObjectIdOr404(id: string, entity: string): Types.ObjectId {
  if (!isValidObjectId(id)) {
    throw new NotFoundException(`${entity} not found.`);
  }
  return new Types.ObjectId(id);
}

export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function pageInfo(page: number, total: number) {
  return {
    page,
    pageSize: PAGE_SIZE,
    total,
    totalPages: Math.ceil(total / PAGE_SIZE),
  };
}

export function excerpt(body: string): string {
  if (body.length <= EXCERPT_LENGTH) {
    return body;
  }
  return `${body.slice(0, EXCERPT_LENGTH).trimEnd()}...`;
}

export function imageIdFromUrl(url: string): string {
  const fileName = new URL(url).pathname.split('/').pop() ?? '';
  return fileName.replace(/\.[^.]+$/, '');
}

export function toImages(urls: string[]) {
  return urls.map((url) => ({ id: imageIdFromUrl(url), url }));
}

interface AuthorStatusRecord {
  status: UserActivityStatus;
}

export async function findPublicPost(
  postModel: Model<BlogPost>,
  userModel: Model<User>,
  postId: string,
) {
  const id = toObjectIdOr404(postId, 'Post');
  const post = await postModel
    .findOne({ _id: id, status: PostStatus.PUBLISHED })
    .exec();
  if (!post) {
    throw new NotFoundException('Post not found.');
  }

  const author = await userModel
    .findById(post.userId)
    .select('status')
    .lean<AuthorStatusRecord>()
    .exec();
  if (!author || author.status === UserActivityStatus.INACTIVE) {
    throw new NotFoundException('Post not found.');
  }
  return post;
}
