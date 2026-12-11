import { apiFetch, type ApiFetchOptions } from "./client";

export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  readAt: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface NotificationsPage {
  items: NotificationItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  unreadCount: number;
}

export interface ListNotificationsParams {
  page?: number;
  unreadOnly?: boolean;
  type?: string;
}

export interface MarkAllNotificationsReadResponse {
  markedReadCount: number;
}

export function listNotifications(
  params?: ListNotificationsParams,
  options?: ApiFetchOptions,
) {
  let queryParams: ApiFetchOptions["params"];
  if (params) {
    queryParams = { ...params };
  }
  return apiFetch<NotificationsPage>("/notifications", {
    ...options,
    params: queryParams,
  });
}

export interface UnreadNotificationCountResponse {
  unreadCount: number;
}

export function getUnreadNotificationCount(options?: ApiFetchOptions) {
  return apiFetch<UnreadNotificationCountResponse>(
    "/notifications/unread-count",
    options,
  );
}

export function markNotificationRead(id: string, options?: ApiFetchOptions) {
  return apiFetch<NotificationItem>(
    `/notifications/${encodeURIComponent(id)}/read`,
    {
      ...options,
      method: "PATCH",
    },
  );
}

export function markAllNotificationsRead(options?: ApiFetchOptions) {
  return apiFetch<MarkAllNotificationsReadResponse>("/notifications/read-all", {
    ...options,
    method: "PATCH",
  });
}
