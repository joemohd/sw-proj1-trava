import { DESIGN_TOKENS } from "@/lib/design-tokens";
import { apiFetch, type ApiFetchOptions } from "./client";

export const POST_TITLE_MAX_LENGTH = 200;
export const POST_MAX_TAGS = 5;
export const TAG_MAX_LENGTH = 30;
export const COMMENT_MAX_LENGTH = 500;
export const POST_MAX_IMAGES = 5;
export const SEARCH_MAX_LENGTH = 100;
export const REPORT_REASON_MAX_LENGTH = 1000;
export const JOURNAL_PAGE_SIZE = DESIGN_TOKENS.DEFAULT_PAGE_SIZE;

export type PostStatus = "draft" | "published" | "archived";
export type EditablePostStatus = Exclude<PostStatus, "archived">;

interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AuthorSummary {
  id: string | null;
  name: string;
}

export interface PostImage {
  id: string;
  url: string;
}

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

export interface PublicPostSummary {
  id: string;
  title: string;
  excerpt: string;
  tags: string[];
  author: AuthorSummary;
  likeCount: number;
  liked?: boolean;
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

export interface AttachedItinerary {
  id: string;
  title: string;
  startDate: string;
}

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
  liked?: boolean;
  comments: CommentsPage;
  itinerary: AttachedItinerary | null;
}

export interface MyPostSummary {
  id: string;
  title: string;
  status: PostStatus;
  tags: string[];
  likeCount: number;
  liked?: boolean;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MyPostsPage extends PageMeta {
  items: MyPostSummary[];
}

export interface LikeStatus {
  liked: boolean;
  likeCount: number;
}

interface AuthorItinerary {
  id: string;
  title: string;
  startDate: string;
  dayCount: number;
}

interface AuthorItinerariesPage extends PageMeta {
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

export type ReportTargetType = "post" | "comment" | "review" | "itinerary";

export interface CreateReportPayload {
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
}

const enc = encodeURIComponent;

export function listPosts(params?: ListPostsParams, options?: ApiFetchOptions) {
  let queryParams: ApiFetchOptions["params"];
  if (params) {
    queryParams = { ...params };
  }
  return apiFetch<PublicPostsPage>("/posts", {
    ...options,
    params: queryParams,
  });
}

export function getPost(
  postId: string,
  commentsPage?: number,
  options?: ApiFetchOptions,
) {
  let queryParams: ApiFetchOptions["params"];
  if (commentsPage) {
    queryParams = { commentsPage };
  }
  return apiFetch<PublicPostDetail>(`/posts/${enc(postId)}`, {
    ...options,
    params: queryParams,
  });
}

export function listPostsByTag(
  tag: string,
  page?: number,
  options?: ApiFetchOptions,
) {
  let queryParams: ApiFetchOptions["params"];
  if (page) {
    queryParams = { page };
  }
  return apiFetch<PublicPostsPage>(`/tags/${enc(tag)}/posts`, {
    ...options,
    params: queryParams,
  });
}

export interface GetAuthorParams {
  postsPage?: number;
  itinerariesPage?: number;
}

export function getAuthor(
  authorId: string,
  pages?: GetAuthorParams,
  options?: ApiFetchOptions,
) {
  let queryParams: ApiFetchOptions["params"];
  if (pages) {
    queryParams = { ...pages };
  }
  return apiFetch<AuthorPage>(`/authors/${enc(authorId)}`, {
    ...options,
    params: queryParams,
  });
}

export function listMyPosts(page?: number, options?: ApiFetchOptions) {
  let queryParams: ApiFetchOptions["params"];
  if (page) {
    queryParams = { page };
  }
  return apiFetch<MyPostsPage>("/posts/mine", {
    ...options,
    params: queryParams,
  });
}

export function getMyPost(postId: string, options?: ApiFetchOptions) {
  return apiFetch<PostResponse>(`/posts/mine/${enc(postId)}`, options);
}

export function createPost(payload: CreatePostPayload) {
  return apiFetch<PostResponse>("/posts", { method: "POST", body: payload });
}

export function updatePost(postId: string, payload: UpdatePostPayload) {
  return apiFetch<PostResponse>(`/posts/${enc(postId)}`, {
    method: "PATCH",
    body: payload,
  });
}

export function deletePost(postId: string) {
  return apiFetch<void>(`/posts/${enc(postId)}`, { method: "DELETE" });
}

export function uploadPostImage(postId: string, file: File) {
  const form = new FormData();
  form.append("file", file);
  return apiFetch<PostResponse>(`/posts/${enc(postId)}/images`, {
    method: "POST",
    body: form,
  });
}

export function deletePostImage(postId: string, imageId: string) {
  return apiFetch<PostResponse>(
    `/posts/${enc(postId)}/images/${enc(imageId)}`,
    { method: "DELETE" },
  );
}

export function attachPostItinerary(postId: string, itineraryId: string | null) {
  return apiFetch<PostResponse>(`/posts/${enc(postId)}/itinerary`, {
    method: "PATCH",
    body: { itineraryId },
  });
}

export function likePost(postId: string) {
  return apiFetch<LikeStatus>(`/posts/${enc(postId)}/like`, { method: "POST" });
}

export function unlikePost(postId: string) {
  return apiFetch<LikeStatus>(`/posts/${enc(postId)}/like`, {
    method: "DELETE",
  });
}

export function addComment(postId: string, text: string) {
  return apiFetch<PostComment>(`/posts/${enc(postId)}/comments`, {
    method: "POST",
    body: { text },
  });
}

export function updateComment(commentId: string, text: string) {
  return apiFetch<PostComment>(`/comments/${enc(commentId)}`, {
    method: "PATCH",
    body: { text },
  });
}

export function deleteComment(commentId: string) {
  return apiFetch<void>(`/comments/${enc(commentId)}`, { method: "DELETE" });
}

export function createReport(payload: CreateReportPayload) {
  return apiFetch<unknown>("/reports", { method: "POST", body: payload });
}
