import { apiFetch, type ApiFetchOptions } from "./client";

/*
 * Blog ("Journal") API — mirrors backend/src/blog/dto/post-response.dto.ts
 * and backend/src/admin/dto/reports.dto.ts exactly. Dates arrive as ISO strings.
 */

// Limits mirrored from backend/src/blog/blog.constants.ts (the backend still enforces them, GEN-13)
export const POST_TITLE_MAX_LENGTH = 200; // BLG-01
export const POST_MAX_TAGS = 5; // BLG-08
export const TAG_MAX_LENGTH = 30; // BLG-08
export const COMMENT_MAX_LENGTH = 500; // BLG-05
export const POST_MAX_IMAGES = 5; // BLG-10
export const POST_IMAGE_MAX_BYTES = 5 * 1024 * 1024; // GEN-08
export const POST_IMAGE_TYPES = ["image/jpeg", "image/png"] as const; // GEN-08
export const SEARCH_MAX_LENGTH = 100; // BLG-09
export const REPORT_REASON_MAX_LENGTH = 1000; // GEN-09
export const JOURNAL_PAGE_SIZE = 10; // GEN-05

/** Backend PostStatus values (lowercase). Authors may only set draft/published. */
export type PostStatus = "draft" | "published" | "archived";
export type EditablePostStatus = Exclude<PostStatus, "archived">;

interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/** A deactivated author arrives as `{ id: null, name: "Deleted user" }` (ACC-12). */
export interface AuthorSummary {
  id: string | null;
  name: string;
}

export interface PostImage {
  id: string;
  url: string;
}

/** BLG-01, BLG-04, BLG-10, BLG-13: a post as returned to its own author. */
export interface PostResponse {
  id: string;
  title: string;
  body: string;
  status: PostStatus;
  tags: string[];
  images: PostImage[];
  authorId: string;
  itineraryId: string | null;
  createdAt: string;
  updatedAt: string;
}

/** BLG-02, BLG-08, BLG-09, BLG-12 */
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

export interface PublicPostsPage extends PageMeta {
  items: PublicPostSummary[];
}

export interface ListPostsParams {
  q?: string;
  tag?: string;
  page?: number;
}

/** BLG-05, BLG-07 */
export interface PostComment {
  id: string;
  postId: string;
  text: string;
  author: AuthorSummary;
  createdAt: string;
  updatedAt: string;
}

export interface CommentsPage extends PageMeta {
  items: PostComment[];
}

/** BLG-13: only present when the attached itinerary is public. */
export interface AttachedItinerary {
  id: string;
  title: string;
  startDate: string;
}

/** BLG-02: GET /api/posts/:id */
export interface PublicPostDetail {
  id: string;
  title: string;
  body: string;
  tags: string[];
  images: PostImage[];
  author: AuthorSummary;
  createdAt: string;
  updatedAt: string;
  likeCount: number;
  comments: CommentsPage;
  itinerary: AttachedItinerary | null;
}

/** BLG-03 */
export interface MyPostSummary {
  id: string;
  title: string;
  status: PostStatus;
  tags: string[];
  likeCount: number;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MyPostsPage extends PageMeta {
  items: MyPostSummary[];
}

/** BLG-06 */
export interface LikeStatus {
  liked: boolean;
  likeCount: number;
}

/** BLG-12 */
export interface AuthorItinerary {
  id: string;
  title: string;
  startDate: string;
  dayCount: number;
}

export interface AuthorItinerariesPage extends PageMeta {
  items: AuthorItinerary[];
}

export interface AuthorPage {
  id: string;
  name: string;
  username: string;
  joinedAt: string;
  posts: PublicPostsPage;
  itineraries: AuthorItinerariesPage;
}

export interface CreatePostPayload {
  title: string;
  body: string;
  tags?: string[];
  status?: EditablePostStatus;
}

export type UpdatePostPayload = Partial<CreatePostPayload>;

/** GEN-09 */
export type ReportTargetType = "post" | "comment" | "review" | "itinerary";

export interface CreateReportPayload {
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
}

const enc = encodeURIComponent;

// ---------------------------------------------------------------- public reads

/** GET /api/posts (BLG-02, BLG-09) */
export function listPosts(params?: ListPostsParams, options?: ApiFetchOptions) {
  return apiFetch<PublicPostsPage>("/posts", {
    ...options,
    params: params ? { ...params } : undefined,
  });
}

/** GET /api/posts/:id?commentsPage= (BLG-02, BLG-05) */
export function getPost(
  postId: string,
  commentsPage?: number,
  options?: ApiFetchOptions,
) {
  return apiFetch<PublicPostDetail>(`/posts/${enc(postId)}`, {
    ...options,
    params: commentsPage ? { commentsPage } : undefined,
  });
}

/** GET /api/tags/:tag/posts (BLG-08) */
export function listPostsByTag(
  tag: string,
  page?: number,
  options?: ApiFetchOptions,
) {
  return apiFetch<PublicPostsPage>(`/tags/${enc(tag)}/posts`, {
    ...options,
    params: page ? { page } : undefined,
  });
}

/** GET /api/authors/:id (BLG-12) */
export function getAuthor(
  authorId: string,
  pages?: { postsPage?: number; itinerariesPage?: number },
  options?: ApiFetchOptions,
) {
  return apiFetch<AuthorPage>(`/authors/${enc(authorId)}`, {
    ...options,
    params: pages ? { ...pages } : undefined,
  });
}

// ---------------------------------------------------------------- author CRUD

/** GET /api/posts/mine (BLG-03) */
export function listMyPosts(page?: number, options?: ApiFetchOptions) {
  return apiFetch<MyPostsPage>("/posts/mine", {
    ...options,
    params: page ? { page } : undefined,
  });
}

/** GET /api/posts/mine/:id (BLG-03, BLG-04) — drafts included */
export function getMyPost(postId: string, options?: ApiFetchOptions) {
  return apiFetch<PostResponse>(`/posts/mine/${enc(postId)}`, options);
}

/** POST /api/posts (BLG-01) */
export function createPost(payload: CreatePostPayload) {
  return apiFetch<PostResponse>("/posts", { method: "POST", body: payload });
}

/** PATCH /api/posts/:id (BLG-04, BLG-08) */
export function updatePost(postId: string, payload: UpdatePostPayload) {
  return apiFetch<PostResponse>(`/posts/${enc(postId)}`, {
    method: "PATCH",
    body: payload,
  });
}

/** DELETE /api/posts/:id (BLG-04) — also removes likes and comments */
export function deletePost(postId: string) {
  return apiFetch<void>(`/posts/${enc(postId)}`, { method: "DELETE" });
}

/** POST /api/posts/:id/images (BLG-10, GEN-08) — multipart field "file" */
export function uploadPostImage(postId: string, file: File) {
  const form = new FormData();
  form.append("file", file);
  return apiFetch<PostResponse>(`/posts/${enc(postId)}/images`, {
    method: "POST",
    body: form,
  });
}

/** DELETE /api/posts/:id/images/:imageId (BLG-10) */
export function deletePostImage(postId: string, imageId: string) {
  return apiFetch<PostResponse>(
    `/posts/${enc(postId)}/images/${enc(imageId)}`,
    { method: "DELETE" },
  );
}

/** PATCH /api/posts/:id/itinerary (BLG-13) — null detaches */
export function attachPostItinerary(postId: string, itineraryId: string | null) {
  return apiFetch<PostResponse>(`/posts/${enc(postId)}/itinerary`, {
    method: "PATCH",
    body: { itineraryId },
  });
}

// ---------------------------------------------------------------- engagement

/** POST /api/posts/:id/like (BLG-06) — 409 when already liked */
export function likePost(postId: string) {
  return apiFetch<LikeStatus>(`/posts/${enc(postId)}/like`, { method: "POST" });
}

/** DELETE /api/posts/:id/like (BLG-06) — 404 when not liked */
export function unlikePost(postId: string) {
  return apiFetch<LikeStatus>(`/posts/${enc(postId)}/like`, {
    method: "DELETE",
  });
}

/** POST /api/posts/:id/comments (BLG-05) */
export function addComment(postId: string, text: string) {
  return apiFetch<PostComment>(`/posts/${enc(postId)}/comments`, {
    method: "POST",
    body: { text },
  });
}

/** PATCH /api/comments/:id (BLG-07) */
export function updateComment(commentId: string, text: string) {
  return apiFetch<PostComment>(`/comments/${enc(commentId)}`, {
    method: "PATCH",
    body: { text },
  });
}

/** DELETE /api/comments/:id (BLG-07) */
export function deleteComment(commentId: string) {
  return apiFetch<void>(`/comments/${enc(commentId)}`, { method: "DELETE" });
}

/** POST /api/reports (GEN-09) — 409 when already reported */
export function createReport(payload: CreateReportPayload) {
  return apiFetch<unknown>("/reports", { method: "POST", body: payload });
}
