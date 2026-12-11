"use client";

import "@/styles/customer-dashboard.css";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ButtonLink,
  CalendarIcon,
  Heading,
  HoldBanner,
  MailIcon,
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
  normalizeBookingStatus,
  resendVerification,
  type BudgetSummary,
  type FlightBookingItem,
  type HotelReservationSummary,
  type MyPostSummary,
  type PublicItinerarySummary,
} from "@/lib/api";
import {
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
  errors: DashboardErrors;
}

const INITIAL_DATA: CustomerDashboardData = {
  preferredCurrency: "USD",
  upcomingFlights: [],
  upcomingHotels: [],
  myItineraries: [],
  featuredBudget: null,
  myPosts: [],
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

interface ActiveBookingHold {
  kind: "flight" | "hotel";
  bookingId: string;
  label: string;
  remainingSeconds: number;
}

interface ExpiredHoldInfo {
  kind: "flight" | "hotel";
  label: string;
}

interface DashboardSnapshot {
  data: CustomerDashboardData;
  activeHold: ActiveBookingHold | null;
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
    budgetRes,
  ] = await Promise.allSettled([
    profilePromise,
    listMyFlightBookings(undefined, { signal }),
    listMyHotelBookings({ signal }),
    itinerariesPromise,
    listMyPosts(1, { signal }),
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
  let featuredBudget: BudgetSummary | null = null;
  if (budgetRes.status === "fulfilled") {
    featuredBudget = budgetRes.value;
  }

  const fetchedAt = new Date();
  const activeHold = computeActiveHold(upcomingFlights, upcomingHotels, fetchedAt.getTime());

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
  upcomingHotels: HotelReservationSummary[],
  nowMs: number,
): ActiveBookingHold | null {
  const candidates: ActiveBookingHold[] = [];

  for (const booking of upcomingFlights) {
    if (
      normalizeBookingStatus(booking.status) === "Pending Payment" &&
      booking.holdExpiresAt
    ) {
      const expiresMs = Date.parse(booking.holdExpiresAt);
      if (expiresMs > nowMs) {
        candidates.push({
          kind: "flight",
          bookingId: booking.id,
          label: booking.segments[0]?.flightNumber ?? "your flight",
          remainingSeconds: Math.max(0, Math.floor((expiresMs - nowMs) / 1000)),
        });
      }
    }
  }

  for (const hotel of upcomingHotels) {
    if (
      normalizeBookingStatus(hotel.status) === "Pending Payment" &&
      hotel.holdExpiresAt
    ) {
      const expiresMs = Date.parse(hotel.holdExpiresAt);
      if (expiresMs > nowMs) {
        candidates.push({
          kind: "hotel",
          bookingId: hotel.id,
          label: hotel.hotel?.name ?? "your hotel stay",
          remainingSeconds: Math.max(0, Math.floor((expiresMs - nowMs) / 1000)),
        });
      }
    }
  }

  if (candidates.length === 0) {
    return null;
  }
  candidates.sort((a, b) => a.remainingSeconds - b.remainingSeconds);
  return candidates[0];
}

export function CustomerDashboard({ user }: RoleDashboardProps) {
  const cacheKey = `dashboard:customer:${user.id}`;
  const { toast } = useToast();
  const abortControllerRef = useRef<AbortController | null>(null);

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
  const [activeHold, setActiveHold] = useState<ActiveBookingHold | null>(() => {
    if (initialCache) {
      return computeActiveHold(
        initialCache.upcomingFlights,
        initialCache.upcomingHotels,
        Date.now(),
      );
    }
    return null;
  });
  const [expiredHold, setExpiredHold] = useState<ExpiredHoldInfo | null>(null);

  const applySnapshot = useCallback(
    (snapshot: Awaited<ReturnType<typeof fetchDashboardSnapshot>>) => {
      writeSessionCache(cacheKey, snapshot.data);
      setNow(snapshot.fetchedAt);
      setActiveHold(snapshot.activeHold);
      if (snapshot.activeHold) {
        setExpiredHold(null);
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

  const handleRetry = useCallback(() => {
    setLoading(true);
    void runFetch();
  }, [runFetch]);

  const handleHoldExpire = useCallback(() => {
    if (activeHold) {
      setExpiredHold({ kind: activeHold.kind, label: activeHold.label });
    }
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
      toast(`Verification link sent to ${user.emailAddress}`);
    } catch {
      toast("Could not resend verification email. Please try again shortly.");
    } finally {
      setResendingVerification(false);
    }
  };

  const firstName = getFirstName(user.fullName, user.username);
  const greeting = getTimeOfDayGreeting(now);
  const dateContext = buildDateContext(data.upcomingFlights[0]?.segments[0], now);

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

  let activeHoldDescription: ReactNode = null;
  if (activeHold) {
    if (activeHold.kind === "flight") {
      activeHoldDescription = (
        <>
          Seats on <strong>{activeHold.label}</strong> are held while you
          complete payment.
        </>
      );
    } else {
      activeHoldDescription = (
        <>
          Rooms at <strong>{activeHold.label}</strong> are held while you
          complete payment.
        </>
      );
    }
  }

  let expiredHoldDescription: ReactNode = null;
  let expiredHoldHref: string = ROUTES.flights;
  if (expiredHold) {
    if (expiredHold.kind === "flight") {
      expiredHoldDescription = (
        <>
          Your seat hold on <strong>{expiredHold.label}</strong> expired and
          inventory was released.
        </>
      );
      expiredHoldHref = ROUTES.flights;
    } else {
      expiredHoldDescription = (
        <>
          Your room hold at <strong>{expiredHold.label}</strong> expired and
          inventory was released.
        </>
      );
      expiredHoldHref = ROUTES.hotels;
    }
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
              <Heading
                as="h1"
                id="desk-heading"
                className="dash-masthead-title"
              >
                {greeting}, {firstName}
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

            {!user.isVerified && (
              <div className="dash-masthead-utility">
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
              </div>
            )}
          </div>

          {activeHold && activeHold.remainingSeconds > 0 && (
            <div className="mt-4">
              <HoldBanner
                live
                remainingSeconds={activeHold.remainingSeconds}
                onExpire={handleHoldExpire}
                description={activeHoldDescription}
                action={
                  <ButtonLink
                    href={ROUTES.paymentCheckout(
                      activeHold.kind,
                      activeHold.bookingId,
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

          {!activeHold && expiredHold && (
            <div className="mt-4">
              <HoldBanner
                state="expired"
                remainingSeconds={0}
                description={expiredHoldDescription}
                action={
                  <ButtonLink
                    href={expiredHoldHref}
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
