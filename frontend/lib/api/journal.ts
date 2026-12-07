import { apiFetch, type ApiFetchOptions } from "./client";

export interface AuthorSummary {
  id: string | null;
  name: string;
}

export interface PublicPostSummary {
  id: string;
  title: string;
  excerpt: string;
  tags: string[];
  author: AuthorSummary;
  likeCount: number;
  commentCount: number;
  createdAt: string;
}

export interface PublicPostsPage {
  items: PublicPostSummary[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ListPostsParams {
  q?: string;
  tag?: string;
  page?: number;
}

export interface PublicPostDetail {
  id: string;
  title: string;
  body: string;
  tags: string[];
  images: { id: string; url: string }[];
  author: AuthorSummary;
  likeCount: number;
  commentCount: number;
  itineraryId: string | null;
  createdAt: string;
  updatedAt: string;
}

/** GET /api/posts (BLG-02, BLG-09) */
export function listPosts(
  params?: ListPostsParams,
  options?: ApiFetchOptions,
) {
  return apiFetch<PublicPostsPage>("/posts", {
    ...options,
    params: params ? { ...params } : undefined,
  });
}

export interface MyPostSummary {
  id: string;
  title: string;
  status: string;
  tags: string[];
  likeCount: number;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MyPostsPage {
  items: MyPostSummary[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/** GET /api/posts/:id (BLG-02) */
export function getPost(postId: string, options?: ApiFetchOptions) {
  return apiFetch<PublicPostDetail>(
    `/posts/${encodeURIComponent(postId)}`,
    options,
  );
}

/** GET /api/posts/mine (BLG-03) */
export function listMyPosts(page?: number, options?: ApiFetchOptions) {
  return apiFetch<MyPostsPage>("/posts/mine", {
    ...options,
    params: page ? { page } : undefined,
  });
}
