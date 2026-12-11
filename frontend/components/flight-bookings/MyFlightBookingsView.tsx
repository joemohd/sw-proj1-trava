"use client";

import { useEffect, useRef, useState } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Button,
  ButtonLink,
  EmptyState,
  Eyebrow,
  Heading,
  Pagination,
  Prose,
  SegmentedControl,
} from "@/components/ui";
import {
  FLIGHT_BOOKING_GROUPS,
  FLIGHT_BOOKING_PAGE_PARAM,
  listMyFlightBookings,
  type FlightBookingGroup,
  type FlightBookingListResponse,
} from "@/lib/api/flight-bookings";
import { DESIGN_TOKENS } from "@/lib/design-tokens";
import { ROUTES } from "@/lib/routes";
import { FlightBookingCard } from "./FlightBookingCard";
import { FlightBookingsSkeleton } from "./FlightBookingStates";
import { errorCopy } from "./flight-booking-helpers";

const PAGE_SIZE = DESIGN_TOKENS.DEFAULT_PAGE_SIZE; // GEN-05

const GROUP_LABEL: Record<FlightBookingGroup, string> = {
  upcoming: "Upcoming",
  past: "Past",
  cancelled: "Cancelled",
};

const EMPTY_COPY: Record<FlightBookingGroup, { title: string; description: string }> = {
  upcoming: {
    title: "No upcoming flights",
    description: "When you book a flight it appears here, with its e-ticket once paid.",
  },
  past: {
    title: "No past flights yet",
    description: "Flights you've already taken are kept here for your records.",
  },
  cancelled: {
    title: "Nothing cancelled",
    description: "Cancelled bookings and payment holds that ran out are listed here.",
  },
};

export type FlightBookingPages = Record<FlightBookingGroup, number>;

export interface MyFlightBookingsViewProps {
  initialData: FlightBookingListResponse | null;
  initialTab: FlightBookingGroup;
  initialPages: FlightBookingPages;
}

function syncUrl(tab: FlightBookingGroup, pages: FlightBookingPages) {
  const params = new URLSearchParams();
  if (tab !== "upcoming") params.set("tab", tab);
  for (const group of FLIGHT_BOOKING_GROUPS) {
    if (pages[group] > 1) params.set(FLIGHT_BOOKING_PAGE_PARAM[group], String(pages[group]));
  }
  const query = params.toString();
  // Native history keeps Next's router in sync without a server round trip.
  window.history.replaceState(null, "", `${ROUTES.myFlightBookings}${query ? `?${query}` : ""}`);
}

/**
 * My Flight Bookings (FLT-25): Upcoming / Past / Cancelled (Expired counts as
 * Cancelled), each paged on its own (GEN-05). The server renders the first
 * view; tab and page changes fetch on the client and keep the URL shareable.
 */
export function MyFlightBookingsView({
  initialData,
  initialTab,
  initialPages,
}: MyFlightBookingsViewProps) {
  const [tab, setTab] = useState<FlightBookingGroup>(initialTab);
  const [pages, setPages] = useState<FlightBookingPages>(initialPages);
  // 0 = the server-rendered list; every later request bumps the key.
  const [requestKey, setRequestKey] = useState(initialData ? 0 : 1);
  const [result, setResult] = useState<{
    key: number;
    data: FlightBookingListResponse | null;
    error: string | null;
    at: number;
  }>(() => ({ key: 0, data: initialData, error: null, at: Date.now() }));
  const listRef = useRef<HTMLDivElement>(null);

  // Client fetch for page changes, retries, and when SSR couldn't authenticate
  // (AuthenticatedShell / apiFetch refresh the session first, ACC-10).
  useEffect(() => {
    if (requestKey === 0) return;
    let active = true;
    listMyFlightBookings(
      { upcomingPage: pages.upcoming, pastPage: pages.past, cancelledPage: pages.cancelled },
      { cache: "no-store" },
    )
      .then((data) => {
        if (active) setResult({ key: requestKey, data, error: null, at: Date.now() });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setResult((prev) => ({
          ...prev,
          key: requestKey,
          error: errorCopy(err, "We couldn't load your flight bookings. Please try again."),
        }));
      });
    return () => {
      active = false;
    };
  }, [requestKey, pages]);

  const data = result.data;
  const loading = result.key !== requestKey;
  const error = loading ? null : result.error;
  const now = result.at;
  const reload = () => setRequestKey((key) => key + 1);

  const changeTab = (next: FlightBookingGroup) => {
    setTab(next);
    syncUrl(next, pages);
  };

  const changePage = (group: FlightBookingGroup, page: number) => {
    const nextPages = { ...pages, [group]: page };
    setPages(nextPages);
    syncUrl(tab, nextPages);
    reload();
    listRef.current?.focus({ preventScroll: false });
  };

  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="My flight bookings">
      {() => {
        if (!data && loading) return <FlightBookingsSkeleton />;

        const group = data?.[tab];
        const counts = FLIGHT_BOOKING_GROUPS.map((g) => ({
          value: g,
          label: `${GROUP_LABEL[g]}${data ? ` (${data[g].total})` : ""}`,
        }));

        return (
          <div className="app-container bookings-page fb-page">
            <header className="bookings-masthead">
              <div className="bookings-masthead-copy">
                <Eyebrow>Bookings</Eyebrow>
                <Heading as="h1">My flights</Heading>
                <Prose variant="lead" className="m-0">
                  Every flight you&apos;ve booked with Trava. Times are shown in each
                  airport&apos;s local time.
                </Prose>
              </div>
              <ButtonLink href={ROUTES.flights} variant="secondary" size="sm">
                Search flights
              </ButtonLink>
            </header>

            <SegmentedControl<FlightBookingGroup>
              name="flight-booking-group"
              options={counts}
              value={tab}
              onChange={changeTab}
              className="fb-tabs"
            />

            {error && (
              <div className="fb-alert" role="alert">
                <p className="m-0">{error}</p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={reload}
                >
                  Try again
                </Button>
              </div>
            )}

            <div
              ref={listRef}
              tabIndex={-1}
              className="fb-list"
              role="region"
              aria-busy={loading}
              aria-label={`${GROUP_LABEL[tab]} flight bookings`}
            >
              {group && group.items.length > 0 ? (
                <ol className="fb-card-list">
                  {group.items.map((booking) => (
                    <li key={booking.id}>
                      <FlightBookingCard
                        booking={booking}
                        archived={tab !== "upcoming"}
                        now={now}
                      />
                    </li>
                  ))}
                </ol>
              ) : group ? (
                <EmptyState
                  title={EMPTY_COPY[tab].title}
                  description={EMPTY_COPY[tab].description}
                  action={
                    <ButtonLink href={ROUTES.flights} variant="primary" size="sm">
                      Search flights
                    </ButtonLink>
                  }
                />
              ) : null}
            </div>

            {group && group.total > PAGE_SIZE && (
              <Pagination
                page={group.page}
                totalItems={group.total}
                pageSize={group.pageSize || PAGE_SIZE}
                onPageChange={(page) => changePage(tab, page)}
                ariaLabel={`${GROUP_LABEL[tab]} bookings pages`}
              />
            )}
          </div>
        );
      }}
    </AuthenticatedShell>
  );
}
