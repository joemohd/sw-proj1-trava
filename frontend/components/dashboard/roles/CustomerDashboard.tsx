"use client";

import "@/styles/customer-dashboard.css";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BellIcon,
  Button,
  ButtonLink,
  CalendarIcon,
  Heading,
  HoldBanner,
  MailIcon,
  MetaText,
  useToast,
  WalletIcon,
} from "@/components/ui";
import {
  getItineraryBudgetSummary,
  getMyProfile,
  listMyFlightBookings,
  listMyHotelBookings,
  listMyItineraries,
  listMyPosts,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  resendVerification,
  type BudgetSummary,
  type FlightBookingItem,
  type HotelReservationSummary,
  type MyPostSummary,
  type NotificationItem,
  type PublicItinerarySummary,
} from "@/lib/api";
import {
  formatShortDate,
  formatTodayLabel,
  getDaysUntil,
  getTimeOfDayGreeting,
} from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { readSessionCache, writeSessionCache } from "@/lib/session-cache";
import type { RoleDashboardProps } from "./types";
import { CustomerItinerariesBand } from "./customer/CustomerItinerariesBand";
import { CustomerJournalBand } from "./customer/CustomerJournalBand";
import { CustomerJourneysBand } from "./customer/CustomerJourneysBand";
import { CustomerSearchDesk } from "./customer/CustomerSearchDesk";

interface DashboardErrors {
  bookings: boolean;
  itineraries: boolean;
  journal: boolean;
}

interface CustomerDashboardData {
  preferredCurrency: string;
  upcomingFlights: FlightBookingItem[];
  upcomingHotels: HotelReservationSummary[];
  myItineraries: PublicItinerarySummary[];
  featuredBudget: BudgetSummary | null;
  myPosts: MyPostSummary[];
  unreadNotifications: NotificationItem[];
  unreadCount: number;
  errors: DashboardErrors;
}

const INITIAL_DATA: CustomerDashboardData = {
  preferredCurrency: "USD",
  upcomingFlights: [],
  upcomingHotels: [],
  myItineraries: [],
  featuredBudget: null,
  myPosts: [],
  unreadNotifications: [],
  unreadCount: 0,
  errors: {
    bookings: false,
    itineraries: false,
    journal: false,
  },
};

function getFirstName(fullName: string, username: string): string {
  const first = fullName.trim().split(/\s+/)[0];
  return first || username;
}

function buildDateContext(
  nextSegment: FlightBookingItem["segments"][number] | undefined,
  now: Date,
): string {
  if (nextSegment) {
    const days = getDaysUntil(nextSegment.departure.timestamp, now.getTime());
    if (days !== null) {
      const countdown =
        days === 0
          ? "Departing today"
          : days === 1
            ? "Departing tomorrow"
            : `Next departure in ${days} days`;
      return `${countdown} · ${nextSegment.departure.iataCode} → ${nextSegment.arrival.iataCode}`;
    }
  }
  return formatTodayLabel(now);
}

function resolveNotificationHref(item: NotificationItem): string | null {
  const type = item.type.toLowerCase();
  const meta = item.metadata ?? {};
  if (typeof meta.itineraryId === "string" && meta.itineraryId) {
    return `${ROUTES.itineraries}/${meta.itineraryId}`;
  }
  if (typeof meta.postId === "string" && meta.postId) {
    return `${ROUTES.journal}/${meta.postId}`;
  }
  if (type.includes("booking") || type.includes("flight") || type.includes("hotel") || type.includes("reservation")) {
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

async function fetchDashboardSnapshot(signal: AbortSignal): Promise<{
  data: CustomerDashboardData;
  activeHold: { booking: FlightBookingItem; remainingSeconds: number } | null;
  fetchedAt: Date;
}> {
  const profilePromise = getMyProfile({ signal });
  const itinerariesPromise = listMyItineraries(1, { signal });

  // Start budget fetch as soon as profile + itineraries settle, without waiting
  // on bookings, journal posts, or notifications.
  const budgetPromise: Promise<BudgetSummary | null> = Promise.allSettled([
    profilePromise,
    itinerariesPromise,
  ]).then(async ([profileRes, itinerariesRes]) => {
    if (signal.aborted) return null;
    const firstItinerary =
      itinerariesRes.status === "fulfilled"
        ? itinerariesRes.value.items[0]
        : undefined;
    if (!firstItinerary) return null;

    const currency =
      profileRes.status === "fulfilled" && profileRes.value.preferredCurrency
        ? profileRes.value.preferredCurrency
        : "USD";

    try {
      return await getItineraryBudgetSummary(firstItinerary.id, currency, {
        signal,
      });
    } catch {
      return null;
    }
  });

  const [
    profileRes,
    flightsRes,
    hotelsRes,
    myItinerariesRes,
    myPostsRes,
    notificationsRes,
    budgetRes,
  ] = await Promise.allSettled([
    profilePromise,
    listMyFlightBookings(undefined, { signal }),
    listMyHotelBookings({ signal }),
    itinerariesPromise,
    listMyPosts(1, { signal }),
    listNotifications({ unreadOnly: true, page: 1 }, { signal }),
    budgetPromise,
  ]);

  const preferredCurrency =
    profileRes.status === "fulfilled" && profileRes.value.preferredCurrency
      ? profileRes.value.preferredCurrency
      : "USD";

  const upcomingFlights =
    flightsRes.status === "fulfilled" ? flightsRes.value.upcoming.items : [];
  const upcomingHotels =
    hotelsRes.status === "fulfilled" ? hotelsRes.value.upcoming : [];
  const myItineraries =
    myItinerariesRes.status === "fulfilled"
      ? myItinerariesRes.value.items
      : [];
  const myPosts =
    myPostsRes.status === "fulfilled" ? myPostsRes.value.items : [];
  const unreadNotifications =
    notificationsRes.status === "fulfilled" ? notificationsRes.value.items : [];
  const unreadCount =
    notificationsRes.status === "fulfilled"
      ? notificationsRes.value.unreadCount
      : 0;
  const featuredBudget =
    budgetRes.status === "fulfilled" ? budgetRes.value : null;

  const fetchedAt = new Date();
  const nowMs = fetchedAt.getTime();
  const pendingBooking = upcomingFlights.find(
    (b) =>
      b.status === "Pending Payment" &&
      b.holdExpiresAt &&
      Date.parse(b.holdExpiresAt) > nowMs,
  );

  const activeHold =
    pendingBooking && pendingBooking.holdExpiresAt
      ? {
          booking: pendingBooking,
          remainingSeconds: Math.max(
            0,
            Math.floor(
              (Date.parse(pendingBooking.holdExpiresAt) - nowMs) / 1000,
            ),
          ),
        }
      : null;

  return {
    fetchedAt,
    activeHold,
    data: {
      preferredCurrency,
      upcomingFlights,
      upcomingHotels,
      myItineraries,
      featuredBudget,
      myPosts,
      unreadNotifications,
      unreadCount,
      errors: {
        bookings:
          flightsRes.status === "rejected" && hotelsRes.status === "rejected",
        itineraries: myItinerariesRes.status === "rejected",
        journal: myPostsRes.status === "rejected",
      },
    },
  };
}

function computeActiveHold(
  upcomingFlights: FlightBookingItem[],
  nowMs: number,
): { booking: FlightBookingItem; remainingSeconds: number } | null {
  const pendingBooking = upcomingFlights.find(
    (b) =>
      b.status === "Pending Payment" &&
      b.holdExpiresAt &&
      Date.parse(b.holdExpiresAt) > nowMs,
  );
  if (!pendingBooking?.holdExpiresAt) return null;
  return {
    booking: pendingBooking,
    remainingSeconds: Math.max(
      0,
      Math.floor((Date.parse(pendingBooking.holdExpiresAt) - nowMs) / 1000),
    ),
  };
}

export function CustomerDashboard({ user }: RoleDashboardProps) {
  const cacheKey = `dashboard:customer:${user.id}`;
  const { toast } = useToast();
  const abortControllerRef = useRef<AbortController | null>(null);
  const notificationsAnchorRef = useRef<HTMLDivElement>(null);

  const [initialCache] = useState(() =>
    readSessionCache<CustomerDashboardData>(cacheKey),
  );
  const [loading, setLoading] = useState(() => initialCache === null);
  const [now, setNow] = useState(() => new Date());
  const [data, setData] = useState<CustomerDashboardData>(
    () => initialCache ?? INITIAL_DATA,
  );
  const [resendingVerification, setResendingVerification] = useState(false);
  const [verificationCooldown, setVerificationCooldown] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [markingRead, setMarkingRead] = useState(false);
  const [activeHold, setActiveHold] = useState<{
    booking: FlightBookingItem;
    remainingSeconds: number;
  } | null>(() =>
    initialCache
      ? computeActiveHold(initialCache.upcomingFlights, Date.now())
      : null,
  );
  const [holdExpiredFlight, setHoldExpiredFlight] = useState<string | null>(
    null,
  );

  const applySnapshot = useCallback(
    (snapshot: Awaited<ReturnType<typeof fetchDashboardSnapshot>>) => {
      writeSessionCache(cacheKey, snapshot.data);
      setNow(snapshot.fetchedAt);
      setActiveHold(snapshot.activeHold);
      if (snapshot.activeHold) setHoldExpiredFlight(null);
      setData(snapshot.data);
      setLoading(false);
    },
    [cacheKey],
  );

  const runFetch = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const snapshot = await fetchDashboardSnapshot(controller.signal);
    if (controller.signal.aborted) return;
    applySnapshot(snapshot);
  }, [applySnapshot]);

  useEffect(() => {
    const controller = new AbortController();
    abortControllerRef.current = controller;

    fetchDashboardSnapshot(controller.signal).then((snapshot) => {
      if (controller.signal.aborted) return;
      applySnapshot(snapshot);
    });

    return () => {
      controller.abort();
    };
  }, [applySnapshot]);

  // Verification resend cooldown countdown
  useEffect(() => {
    if (verificationCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setVerificationCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [verificationCooldown]);

  // Dismiss anchored notifications popover on outside click or Escape
  useEffect(() => {
    if (!notificationsOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (
        notificationsAnchorRef.current &&
        !notificationsAnchorRef.current.contains(event.target as Node)
      ) {
        setNotificationsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNotificationsOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [notificationsOpen]);

  const handleRetry = useCallback(() => {
    setLoading(true);
    void runFetch();
  }, [runFetch]);

  const handleHoldExpire = useCallback(() => {
    setHoldExpiredFlight(
      activeHold?.booking.segments[0]?.flightNumber ?? "your flight",
    );
    setActiveHold(null);
  }, [activeHold]);

  const handleResendVerification = async () => {
    if (resendingVerification || verificationCooldown > 0) return;
    setResendingVerification(true);
    try {
      await resendVerification(user.emailAddress);
      setVerificationCooldown(60);
      toast(`Verification link sent to ${user.emailAddress}.`);
    } catch {
      toast("Could not resend verification email. Please try again shortly.");
    } finally {
      setResendingVerification(false);
    }
  };

  const handleMarkOneRead = async (item: NotificationItem) => {
    // Optimistic removal (<50ms Doherty threshold)
    const prevNotifications = data.unreadNotifications;
    const prevCount = data.unreadCount;
    const nextNotifications = prevNotifications.filter((n) => n.id !== item.id);
    const nextCount = Math.max(0, prevCount - 1);

    setData((prev) => ({
      ...prev,
      unreadNotifications: nextNotifications,
      unreadCount: nextCount,
    }));
    if (nextCount === 0) setNotificationsOpen(false);

    try {
      await markNotificationRead(item.id);
    } catch {
      setData((prev) => ({
        ...prev,
        unreadNotifications: prevNotifications,
        unreadCount: prevCount,
      }));
      toast("Could not mark notification as read.");
    }
  };

  const handleMarkAllRead = async () => {
    if (markingRead) return;
    setMarkingRead(true);
    try {
      await markAllNotificationsRead();
      setData((prev) => ({
        ...prev,
        unreadNotifications: [],
        unreadCount: 0,
      }));
      setNotificationsOpen(false);
      toast("All notifications marked as read.");
    } catch {
      toast("Could not update notifications right now.");
    } finally {
      setMarkingRead(false);
    }
  };

  const firstName = getFirstName(user.fullName, user.username);
  const greeting = getTimeOfDayGreeting(now);
  const dateContext = buildDateContext(data.upcomingFlights[0]?.segments[0], now);
  const visibleNotifications = data.unreadNotifications.slice(0, 5);
  const hiddenNotificationCount = Math.max(
    0,
    data.unreadCount - visibleNotifications.length,
  );

  return (
    <div
      className="dash-shell"
      aria-label={`Customer dashboard for ${user.username}`}
    >
      {/* Masthead + Tabbed Search Desk */}
      <section className="dash-masthead" aria-labelledby="desk-heading">
        <div className="app-container">
          <div className="dash-masthead-top">
            <div>
              <span className="dash-greeting-script">{greeting}</span>
              <Heading
                as="h1"
                id="desk-heading"
                className="dash-masthead-title"
              >
                Welcome back, {firstName}
              </Heading>
              <div className="dash-masthead-meta">
                <span className="dash-meta-chip">
                  <CalendarIcon size={14} />
                  {dateContext}
                </span>
                <span className="dash-meta-chip">
                  <WalletIcon size={14} />
                  Budgets in {data.preferredCurrency}
                </span>
              </div>
            </div>

            {(!user.isVerified || data.unreadCount > 0) && (
              <div className="dash-masthead-utility">
                {!user.isVerified && (
                  <button
                    type="button"
                    className="dash-utility-btn"
                    data-tone={verificationCooldown > 0 ? "sent" : "warning"}
                    disabled={resendingVerification || verificationCooldown > 0}
                    onClick={handleResendVerification}
                  >
                    <MailIcon size={14} />
                    {resendingVerification
                      ? "Sending link…"
                      : verificationCooldown > 0
                        ? `Link sent · Resend in ${verificationCooldown}s`
                        : "Verify email to book"}
                  </button>
                )}

                {data.unreadCount > 0 && (
                  <div
                    ref={notificationsAnchorRef}
                    className="dash-notifications-anchor"
                  >
                    <button
                      type="button"
                      className="dash-utility-btn"
                      aria-expanded={notificationsOpen}
                      aria-haspopup="dialog"
                      onClick={() => setNotificationsOpen((open) => !open)}
                    >
                      <BellIcon size={14} />
                      {data.unreadCount}{" "}
                      {data.unreadCount === 1 ? "update" : "updates"}
                      <span className="dash-unread-dot" aria-hidden="true" />
                    </button>

                    {notificationsOpen && visibleNotifications.length > 0 && (
                      <div
                        role="dialog"
                        aria-label="Unread updates"
                        className="dash-notifications-popover"
                      >
                        <div className="dash-notifications-head">
                          <MetaText tabular>
                            Unread updates ({data.unreadCount})
                          </MetaText>
                          <Button
                            variant="secondary"
                            size="sm"
                            status={markingRead ? "pending" : "idle"}
                            pendingLabel="Updating…"
                            onClick={handleMarkAllRead}
                          >
                            Mark all read
                          </Button>
                        </div>

                        <ul className="dash-notification-list">
                          {visibleNotifications.map((item) => {
                            const href = resolveNotificationHref(item);
                            return (
                              <li
                                key={item.id}
                                className="dash-notification-item"
                              >
                                <div className="min-w-0 flex-1">
                                  {href ? (
                                    <Link
                                      href={href}
                                      className="dash-notification-link"
                                      onClick={() => {
                                        setNotificationsOpen(false);
                                        void handleMarkOneRead(item);
                                      }}
                                    >
                                      {item.title}
                                    </Link>
                                  ) : (
                                    <strong className="text-sm font-medium text-text-primary">
                                      {item.title}
                                    </strong>
                                  )}
                                  <p className="m-0 text-xs text-text-secondary">
                                    {item.message}
                                  </p>
                                </div>

                                <div className="dash-notification-meta">
                                  <MetaText tabular>
                                    {formatShortDate(item.createdAt)}
                                  </MetaText>
                                  <button
                                    type="button"
                                    className="dash-notification-dismiss"
                                    aria-label={`Mark "${item.title}" as read`}
                                    onClick={() => void handleMarkOneRead(item)}
                                  >
                                    Dismiss
                                  </button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>

                        {hiddenNotificationCount > 0 && (
                          <div className="dash-notifications-foot">
                            <MetaText tabular>
                              +{hiddenNotificationCount} more unread{" "}
                              {hiddenNotificationCount === 1
                                ? "update"
                                : "updates"}
                            </MetaText>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {activeHold && activeHold.remainingSeconds > 0 && (
            <div className="mt-4">
              <HoldBanner
                live
                remainingSeconds={activeHold.remainingSeconds}
                onExpire={handleHoldExpire}
                description={
                  <>
                    Seats on{" "}
                    <strong>
                      {activeHold.booking.segments[0]?.flightNumber ??
                        "your flight"}
                    </strong>{" "}
                    are held while you complete payment.
                  </>
                }
                action={
                  <ButtonLink
                    href={ROUTES.bookings}
                    variant="primary"
                    size="sm"
                  >
                    Complete payment
                  </ButtonLink>
                }
              />
            </div>
          )}

          {!activeHold && holdExpiredFlight && (
            <div className="mt-4">
              <HoldBanner
                state="expired"
                remainingSeconds={0}
                description={
                  <>
                    Your seat hold on <strong>{holdExpiredFlight}</strong>{" "}
                    expired and inventory was released.
                  </>
                }
                action={
                  <ButtonLink
                    href={ROUTES.flights}
                    variant="secondary"
                    size="sm"
                  >
                    Re-check availability
                  </ButtonLink>
                }
              />
            </div>
          )}

          <CustomerSearchDesk />
        </div>
      </section>

      {/* At-a-Glance 3-Card Row (User's own items + clear links to browse) */}
      <div className="dash-workspace">
        <div className="app-container">
          <div className="dash-trio-grid">
            <CustomerJourneysBand
              loading={loading}
              error={data.errors.bookings}
              onRetry={handleRetry}
              upcomingFlights={data.upcomingFlights}
              upcomingHotels={data.upcomingHotels}
            />

            <CustomerItinerariesBand
              loading={loading}
              error={data.errors.itineraries}
              onRetry={handleRetry}
              myItineraries={data.myItineraries}
              featuredBudget={data.featuredBudget}
              preferredCurrency={data.preferredCurrency}
            />

            <CustomerJournalBand
              loading={loading}
              error={data.errors.journal}
              onRetry={handleRetry}
              myPosts={data.myPosts}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
