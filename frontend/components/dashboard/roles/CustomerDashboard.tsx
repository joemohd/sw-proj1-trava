"use client";

import "@/styles/customer-dashboard.css";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { supportsAnchoredPopover, toAnchorName } from "@/lib/css-features";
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
  normalizeBookingStatus,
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
import { DESIGN_TOKENS } from "@/lib/design-tokens";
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
      let countdown: string;
      if (days === 0) {
        countdown = "Departing today";
      } else if (days === 1) {
        countdown = "Departing tomorrow";
      } else {
        countdown = `Next departure in ${days} days`;
      }
      return `${countdown} · ${nextSegment.departure.iataCode} → ${nextSegment.arrival.iataCode}`;
    }
  }
  return formatTodayLabel(now);
}

function resolveNotificationHref(item: NotificationItem): string | null {
  const type = item.type.toLowerCase();
  const meta = item.metadata ?? {};
  if (typeof meta.itineraryId === "string" && meta.itineraryId) {
    return ROUTES.myItinerary(meta.itineraryId);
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

interface ActiveFlightHold {
  booking: FlightBookingItem;
  remainingSeconds: number;
}

interface DashboardSnapshot {
  data: CustomerDashboardData;
  activeHold: ActiveFlightHold | null;
  fetchedAt: Date;
}

async function fetchDashboardSnapshot(
  signal: AbortSignal,
): Promise<DashboardSnapshot> {
  const profilePromise = getMyProfile({ signal });
  const itinerariesPromise = listMyItineraries(1, { signal });

  const budgetPromise: Promise<BudgetSummary | null> = Promise.allSettled([
    profilePromise,
    itinerariesPromise,
  ]).then(async ([profileRes, itinerariesRes]) => {
    if (signal.aborted) {
      return null;
    }
    let firstItinerary: PublicItinerarySummary | undefined;
    if (itinerariesRes.status === "fulfilled") {
      firstItinerary = itinerariesRes.value.items[0];
    }
    if (!firstItinerary) {
      return null;
    }

    let currency = "USD";
    if (
      profileRes.status === "fulfilled" &&
      profileRes.value.preferredCurrency
    ) {
      currency = profileRes.value.preferredCurrency;
    }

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

  let preferredCurrency = "USD";
  if (
    profileRes.status === "fulfilled" &&
    profileRes.value.preferredCurrency
  ) {
    preferredCurrency = profileRes.value.preferredCurrency;
  }

  let upcomingFlights: FlightBookingItem[] = [];
  if (flightsRes.status === "fulfilled") {
    upcomingFlights = flightsRes.value.upcoming.items;
  }
  const upcomingHotels: HotelReservationSummary[] = [];
  if (hotelsRes.status === "fulfilled") {
    const seenHotelIds = new Set<string>();
    const combinedHotels = [
      ...(hotelsRes.value.pendingPayment ?? []),
      ...hotelsRes.value.upcoming,
    ];
    for (const hotel of combinedHotels) {
      if (!seenHotelIds.has(hotel.id)) {
        seenHotelIds.add(hotel.id);
        upcomingHotels.push(hotel);
      }
    }
  }
  let myItineraries: PublicItinerarySummary[] = [];
  if (myItinerariesRes.status === "fulfilled") {
    myItineraries = myItinerariesRes.value.items;
  }
  let myPosts: MyPostSummary[] = [];
  if (myPostsRes.status === "fulfilled") {
    myPosts = myPostsRes.value.items;
  }
  let unreadNotifications: NotificationItem[] = [];
  let unreadCount = 0;
  if (notificationsRes.status === "fulfilled") {
    unreadNotifications = notificationsRes.value.items;
    unreadCount = notificationsRes.value.unreadCount;
  }
  let featuredBudget: BudgetSummary | null = null;
  if (budgetRes.status === "fulfilled") {
    featuredBudget = budgetRes.value;
  }

  const fetchedAt = new Date();
  const activeHold = computeActiveHold(upcomingFlights, fetchedAt.getTime());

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
          flightsRes.status === "rejected" || hotelsRes.status === "rejected",
        itineraries: myItinerariesRes.status === "rejected",
        journal: myPostsRes.status === "rejected",
      },
    },
  };
}

function computeActiveHold(
  upcomingFlights: FlightBookingItem[],
  nowMs: number,
): ActiveFlightHold | null {
  const pendingBooking = upcomingFlights.find(
    (b) =>
      normalizeBookingStatus(b.status) === "Pending Payment" &&
      b.holdExpiresAt &&
      Date.parse(b.holdExpiresAt) > nowMs,
  );
  if (!pendingBooking?.holdExpiresAt) {
    return null;
  }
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
  const notificationsPopoverRef = useRef<HTMLDivElement>(null);
  const notificationsWasOpenRef = useRef(false);
  const notificationsId = useId();
  const notificationsPanelId = `${notificationsId}-panel`;
  const notificationsAnchorStyle = {
    "--popover-anchor": toAnchorName("dash-notif", notificationsId),
  } as CSSProperties;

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
  const [activeHold, setActiveHold] = useState<ActiveFlightHold | null>(() => {
    if (initialCache) {
      return computeActiveHold(initialCache.upcomingFlights, Date.now());
    }
    return null;
  });
  const [holdExpiredFlight, setHoldExpiredFlight] = useState<string | null>(
    null,
  );

  const applySnapshot = useCallback(
    (snapshot: Awaited<ReturnType<typeof fetchDashboardSnapshot>>) => {
      writeSessionCache(cacheKey, snapshot.data);
      setNow(snapshot.fetchedAt);
      setActiveHold(snapshot.activeHold);
      if (snapshot.activeHold) {
        setHoldExpiredFlight(null);
      }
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
    if (controller.signal.aborted) {
      return;
    }
    applySnapshot(snapshot);
  }, [applySnapshot]);

  useEffect(() => {
    const controller = new AbortController();
    abortControllerRef.current = controller;

    fetchDashboardSnapshot(controller.signal).then((snapshot) => {
      if (controller.signal.aborted) {
        return;
      }
      applySnapshot(snapshot);
    });

    return () => {
      controller.abort();
    };
  }, [applySnapshot]);

  useEffect(() => {
    if (verificationCooldown <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setVerificationCooldown((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [verificationCooldown]);

  const nativeNotificationsPopover = notificationsOpen && supportsAnchoredPopover();

  useLayoutEffect(() => {
    const popover = notificationsPopoverRef.current;
    if (!notificationsOpen || !popover || !nativeNotificationsPopover) {
      return;
    }
    try {
      popover.showPopover();
    } catch {
    }
  }, [notificationsOpen, nativeNotificationsPopover]);

  useEffect(() => {
    if (!notificationsOpen || nativeNotificationsPopover) {
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      if (
        notificationsAnchorRef.current &&
        !notificationsAnchorRef.current.contains(event.target as Node)
      ) {
        setNotificationsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [notificationsOpen, nativeNotificationsPopover]);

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
    if (resendingVerification || verificationCooldown > 0) {
      return;
    }
    setResendingVerification(true);
    try {
      await resendVerification(user.emailAddress);
      setVerificationCooldown(DESIGN_TOKENS.RESEND_COOLDOWN_SECONDS);
      toast(`Verification link sent to ${user.emailAddress}.`);
    } catch {
      toast("Could not resend verification email. Please try again shortly.");
    } finally {
      setResendingVerification(false);
    }
  };

  const handleMarkOneRead = async (item: NotificationItem) => {
    const prevNotifications = data.unreadNotifications;
    const prevCount = data.unreadCount;
    const nextNotifications = prevNotifications.filter((n) => n.id !== item.id);
    const nextCount = Math.max(0, prevCount - 1);

    setData((prev) => ({
      ...prev,
      unreadNotifications: nextNotifications,
      unreadCount: nextCount,
    }));
    if (nextCount === 0) {
      setNotificationsOpen(false);
    }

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
    if (markingRead) {
      return;
    }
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

  let verificationTone: "sent" | "warning" = "warning";
  if (verificationCooldown > 0) {
    verificationTone = "sent";
  }

  let verificationLabel = "Verify email to book";
  if (resendingVerification) {
    verificationLabel = "Sending link…";
  } else if (verificationCooldown > 0) {
    verificationLabel = `Link sent · Resend in ${verificationCooldown}s`;
  }

  let notificationsControlsId: string | undefined;
  if (notificationsOpen) {
    notificationsControlsId = notificationsPanelId;
  }

  let unreadCountLabel = "updates";
  if (data.unreadCount === 1) {
    unreadCountLabel = "update";
  }

  let popoverAttr: "auto" | undefined;
  if (nativeNotificationsPopover) {
    popoverAttr = "auto";
  }

  let markAllStatus: "pending" | "idle" = "idle";
  if (markingRead) {
    markAllStatus = "pending";
  }

  let hiddenNotificationLabel = "updates";
  if (hiddenNotificationCount === 1) {
    hiddenNotificationLabel = "update";
  }

  return (
    <div
      className="dash-shell"
      role="region"
      aria-label={`Customer dashboard for ${user.username}`}
    >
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
                    data-tone={verificationTone}
                    disabled={resendingVerification || verificationCooldown > 0}
                    onClick={handleResendVerification}
                  >
                    <MailIcon size={14} />
                    {verificationLabel}
                  </button>
                )}

                {data.unreadCount > 0 && (
                  <div
                    ref={notificationsAnchorRef}
                    className="dash-notifications-anchor"
                  >
                    <button
                      type="button"
                      className="dash-utility-btn dash-notifications-trigger"
                      style={notificationsAnchorStyle}
                      aria-expanded={notificationsOpen}
                      aria-haspopup="dialog"
                      aria-controls={notificationsControlsId}
                      onPointerDown={() => {
                        notificationsWasOpenRef.current = notificationsOpen;
                      }}
                      onClick={() => {
                        if (notificationsWasOpenRef.current) {
                          notificationsWasOpenRef.current = false;
                          setNotificationsOpen(false);
                          return;
                        }
                        setNotificationsOpen((open) => !open);
                      }}
                    >
                      <BellIcon size={14} />
                      {data.unreadCount} {unreadCountLabel}
                      <span className="dash-unread-dot" aria-hidden="true" />
                    </button>

                    {notificationsOpen && visibleNotifications.length > 0 && (
                      <div
                        ref={notificationsPopoverRef}
                        id={notificationsPanelId}
                        role="dialog"
                        aria-label="Unread updates"
                        popover={popoverAttr}
                        style={notificationsAnchorStyle}
                        onToggle={(event) => {
                          if ((event.nativeEvent as ToggleEvent).newState === "closed") {
                            setNotificationsOpen(false);
                          }
                        }}
                        className="dash-notifications-popover"
                      >
                        <div className="dash-notifications-head">
                          <MetaText tabular>
                            Unread updates ({data.unreadCount})
                          </MetaText>
                          <Button
                            variant="secondary"
                            size="sm"
                            status={markAllStatus}
                            pendingLabel="Updating…"
                            onClick={handleMarkAllRead}
                          >
                            Mark all read
                          </Button>
                        </div>

                        <ul className="dash-notification-list">
                          {visibleNotifications.map((item) => {
                            const href = resolveNotificationHref(item);
                            let titleContent: ReactNode;
                            if (href) {
                              titleContent = (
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
                              );
                            } else {
                              titleContent = (
                                <strong className="text-sm font-medium text-text-primary">
                                  {item.title}
                                </strong>
                              );
                            }
                            return (
                              <li
                                key={item.id}
                                className="dash-notification-item"
                              >
                                <div className="min-w-0 flex-1">
                                  {titleContent}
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
                              {hiddenNotificationLabel}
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
                    href={ROUTES.paymentCheckout(
                      "flight",
                      activeHold.booking.id,
                    )}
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
