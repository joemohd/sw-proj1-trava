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
} from "@/lib/api";
import { formatShortDate } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { Button } from "./Button";
import { BellIcon } from "./Icons";
import { MetaText } from "./Typography";

function resolveNotificationHref(item: NotificationItem): string | null {
  const type = item.type.toLowerCase();
  const meta = item.metadata ?? {};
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

export function NotificationBell() {
  const panelId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const loadNotifications = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await listNotifications({ page: 1 }, { signal });
      if (!signal?.aborted) {
        setItems(res.items);
        setUnreadCount(res.unreadCount);
      }
    } catch {
      // Ignore load errors
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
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
    listNotifications({ page: 1 }, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setItems(res.items);
          setUnreadCount(res.unreadCount);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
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

  return (
    <div ref={wrapRef} className="nav-notif-wrap">
      <button
        type="button"
        className="nav-notif-trigger"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={panelId}
        onClick={() => {
          setOpen((prev) => {
            const next = !prev;
            if (next) {
              setLoading(true);
            }
            return next;
          });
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
          id={panelId}
          role="dialog"
          aria-label="Notifications"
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

          {!loading && items.length === 0 && (
            <div className="nav-notif-empty">You&apos;re all caught up.</div>
          )}

          {items.length > 0 && (
            <ul className="nav-notif-list">
              {items.map((item) => {
                const href = resolveNotificationHref(item);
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
          )}
        </div>
      )}
    </div>
  );
}
