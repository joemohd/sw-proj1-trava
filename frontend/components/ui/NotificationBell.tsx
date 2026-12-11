"use client";

import "@/styles/notifications.css";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
  type UserRole,
} from "@/lib/api";
import { formatShortDate } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { Button } from "./Button";
import { BellIcon } from "./Icons";
import { MetaText } from "./Typography";

export interface NotificationBellProps {
  role?: UserRole;
}

function resolveNotificationHref(item: NotificationItem, role?: UserRole): string | null {
  const type = item.type.toLowerCase();
  const meta = item.metadata ?? {};
  if (role === "admin") {
    if (type.includes("booking") || type.includes("reservation") || type.includes("refund") || type.includes("flight") || type.includes("hotel")) {
      return ROUTES.adminBookings;
    }
    if (type.includes("report") || type.includes("post") || type.includes("comment") || type.includes("review")) {
      return ROUTES.adminModeration;
    }
    if (type.includes("provider")) {
      return ROUTES.adminProviders;
    }
    if (type.includes("account") || type.includes("suspend")) {
      return ROUTES.adminAccounts;
    }
    return ROUTES.dashboard;
  }
  if (role === "airline moderator") {
    if (type.includes("flight") || type.includes("booking") || type.includes("refund")) {
      return ROUTES.airlineFlights;
    }
    return ROUTES.dashboard;
  }
  if (role === "hotel moderator") {
    if (type.includes("reservation") || type.includes("booking") || type.includes("refund") || type.includes("hotel")) {
      return ROUTES.hotelReservations;
    }
    if (type.includes("review")) {
      return ROUTES.hotelReviews;
    }
    return ROUTES.dashboard;
  }
  if (typeof meta.itineraryId === "string" && meta.itineraryId) {
    return ROUTES.myItinerary(meta.itineraryId);
  }
  if (typeof meta.postId === "string" && meta.postId) {
    return `${ROUTES.journal}/${meta.postId}`;
  }
  if (type.includes("provider")) {
    return ROUTES.dashboard;
  }
  if (type.includes("booking") || type.includes("flight") || type.includes("hotel") || type.includes("reservation") || type.includes("refund")) {
    return ROUTES.bookings;
  }
  if (type.includes("itinerary")) {
    return ROUTES.myItineraries;
  }
  if (type.includes("post") || type.includes("comment") || type.includes("journal")) {
    return ROUTES.myJournal;
  }
  return null;
}

export function NotificationBell({ role }: NotificationBellProps) {
  const panelId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const loadNotifications = useCallback(async (targetPage = 1, append = false, signal?: AbortSignal) => {
    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await listNotifications({ page: targetPage }, { signal });
      if (!signal?.aborted) {
        setItems((prev) => {
          if (append) {
            const seen = new Set(prev.map((entry) => entry.id));
            return [...prev, ...res.items.filter((entry) => !seen.has(entry.id))];
          }
          return res.items;
        });
        setUnreadCount(res.unreadCount);
        setPage(res.page);
        setTotalPages(Math.max(1, res.totalPages));
      }
    } catch {
      if (!signal?.aborted) {
        setError("Could not load notifications.");
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getUnreadNotificationCount({ signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setUnreadCount(res.unreadCount);
        }
      })
      .catch(() => {
        // Ignore badge fetch errors
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void loadNotifications(1, false, controller.signal);
      }
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      controller.abort();
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open, loadNotifications]);

  useEffect(() => {
    if (open) {
      panelRef.current?.focus();
    }
  }, [open]);

  const handleMarkOneRead = async (item: NotificationItem) => {
    if (item.isRead) {
      return;
    }
    setItems((prev) =>
      prev.map((entry) => (entry.id === item.id ? { ...entry, isRead: true } : entry)),
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
    try {
      await markNotificationRead(item.id);
    } catch {
      void loadNotifications();
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) {
      return;
    }
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      setItems((prev) => prev.map((entry) => ({ ...entry, isRead: true })));
      setUnreadCount(0);
    } catch {
      void loadNotifications();
    } finally {
      setMarkingAll(false);
    }
  };

  let badgeLabel = "";
  if (unreadCount > 99) {
    badgeLabel = "99+";
  } else if (unreadCount > 0) {
    badgeLabel = String(unreadCount);
  }

  let ariaLabel = "Notifications";
  if (unreadCount > 0) {
    ariaLabel = `Notifications (${unreadCount} unread)`;
  }

  let markAllStatus: "pending" | "idle" = "idle";
  if (markingAll) {
    markAllStatus = "pending";
  }

  let ariaControls: string | undefined;
  if (open) {
    ariaControls = panelId;
  }

  let loadMoreStatus: "pending" | "idle" = "idle";
  if (loadingMore) {
    loadMoreStatus = "pending";
  }

  return (
    <div ref={wrapRef} className="nav-notif-wrap">
      <button
        ref={triggerRef}
        type="button"
        className="nav-notif-trigger"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={ariaControls}
        onClick={() => {
          setOpen((prev) => !prev);
        }}
      >
        <BellIcon size={17} />
        {badgeLabel && (
          <span className="nav-notif-badge" aria-hidden="true">
            {badgeLabel}
          </span>
        )}
      </button>

      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="Notifications"
          tabIndex={-1}
          className="nav-notif-popover"
        >
          <div className="nav-notif-head">
            <MetaText tabular>Notifications ({unreadCount} unread)</MetaText>
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                status={markAllStatus}
                pendingLabel="Updating…"
                onClick={handleMarkAllRead}
              >
                Mark all read
              </Button>
            )}
          </div>

          {loading && items.length === 0 && (
            <div className="nav-notif-empty">Loading notifications…</div>
          )}

          {!loading && error && items.length === 0 && (
            <div className="nav-notif-empty" role="alert">
              <p className="nav-notif-error-copy">{error}</p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void loadNotifications(1, false)}
              >
                Try again
              </Button>
            </div>
          )}

          {!loading && !error && items.length === 0 && (
            <div className="nav-notif-empty">You&apos;re all caught up.</div>
          )}

          {items.length > 0 && (
            <>
              <ul className="nav-notif-list">
                {items.map((item) => {
                  const href = resolveNotificationHref(item, role);
                  let titleNode: ReactNode;
                  if (href) {
                    titleNode = (
                      <Link
                        href={href}
                        className="nav-notif-title"
                        onClick={() => {
                          setOpen(false);
                          void handleMarkOneRead(item);
                        }}
                      >
                        {item.title}
                      </Link>
                    );
                  } else {
                    titleNode = <span className="nav-notif-title">{item.title}</span>;
                  }

                  let itemClass = "nav-notif-item";
                  if (!item.isRead) {
                    itemClass = "nav-notif-item is-unread";
                  }

                  return (
                    <li key={item.id} className={itemClass}>
                      <div className="min-w-0 flex-1">
                        {titleNode}
                        <p className="nav-notif-msg">{item.message}</p>
                      </div>
                      <div className="nav-notif-meta">
                        <MetaText tabular>{formatShortDate(item.createdAt)}</MetaText>
                        {!item.isRead && (
                          <button
                            type="button"
                            className="nav-notif-read-btn"
                            aria-label={`Mark "${item.title}" as read`}
                            onClick={() => void handleMarkOneRead(item)}
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {page < totalPages && (
                <div className="nav-notif-foot">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    fullWidth
                    status={loadMoreStatus}
                    pendingLabel="Loading…"
                    onClick={() => void loadNotifications(page + 1, true)}
                  >
                    Load older notifications
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
