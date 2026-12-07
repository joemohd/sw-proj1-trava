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

/** GET /api/notifications (GEN-01) */
export function listNotifications(
  params?: { page?: number; unreadOnly?: boolean; type?: string },
  options?: ApiFetchOptions,
) {
  return apiFetch<NotificationsPage>("/notifications", {
    ...options,
    params: params ? { ...params } : undefined,
  });
}

/** PATCH /api/notifications/:id/read (GEN-01) */
export function markNotificationRead(id: string, options?: ApiFetchOptions) {
  return apiFetch<NotificationItem>(
    `/notifications/${encodeURIComponent(id)}/read`,
    {
      ...options,
      method: "PATCH",
    },
  );
}

/** PATCH /api/notifications/read-all (GEN-01) */
export function markAllNotificationsRead(options?: ApiFetchOptions) {
  return apiFetch<{ markedReadCount: number }>("/notifications/read-all", {
    ...options,
    method: "PATCH",
  });
}
