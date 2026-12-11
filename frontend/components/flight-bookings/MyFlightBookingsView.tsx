"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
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

const PAGE_SIZE = DESIGN_TOKENS.DEFAULT_PAGE_SIZE;

const GROUP_LABEL: Record<FlightBookingGroup, string> = {
  upcoming: "Upcoming",
  past: "Past",
  cancelled: "Cancelled",
};

interface EmptyBookingsCopy {
  title: string;
  description: string;
}

const EMPTY_COPY: Record<FlightBookingGroup, EmptyBookingsCopy> = {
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

interface FlightBookingsFetchResult {
  key: number;
  data: FlightBookingListResponse | null;
  error: string | null;
  at: number;
}

export interface MyFlightBookingsViewProps {
  initialData: FlightBookingListResponse | null;
  initialTab: FlightBookingGroup;
  initialPages: FlightBookingPages;
}

function syncUrl(tab: FlightBookingGroup, pages: FlightBookingPages) {
  const params = new URLSearchParams();
  if (tab !== "upcoming") {
    params.set("tab", tab);
  }
  for (const group of FLIGHT_BOOKING_GROUPS) {
    if (pages[group] > 1) {
      params.set(FLIGHT_BOOKING_PAGE_PARAM[group], String(pages[group]));
    }
  }
  const query = params.toString();
  let querySuffix = "";
  if (query) {
    querySuffix = `?${query}`;
  }
  window.history.replaceState(null, "", `${ROUTES.myFlightBookings}${querySuffix}`);
}

export function MyFlightBookingsView({
  initialData,
  initialTab,
  initialPages,
}: MyFlightBookingsViewProps) {
  const [tab, setTab] = useState<FlightBookingGroup>(initialTab);
  const [pages, setPages] = useState<FlightBookingPages>(initialPages);
  let initialRequestKey = 1;
  if (initialData) {
    initialRequestKey = 0;
  }
  const [requestKey, setRequestKey] = useState(initialRequestKey);
  const [result, setResult] = useState<FlightBookingsFetchResult>(() => ({
    key: 0,
    data: initialData,
    error: null,
    at: Date.now(),
  }));
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (requestKey === 0) {
      return;
    }
    let active = true;
    listMyFlightBookings(
      { upcomingPage: pages.upcoming, pastPage: pages.past, cancelledPage: pages.cancelled },
      { cache: "no-store" },
    )
      .then((data) => {
        if (active) {
          setResult({ key: requestKey, data, error: null, at: Date.now() });
        }
      })
      .catch((err: unknown) => {
        if (!active) {
          return;
        }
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
  let error: string | null = result.error;
  if (loading) {
    error = null;
  }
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
        if (!data && loading) {
          return <FlightBookingsSkeleton />;
        }

        const group = data?.[tab];
        const counts = FLIGHT_BOOKING_GROUPS.map((g) => {
          let countSuffix = "";
          if (data) {
            countSuffix = ` (${data[g].total})`;
          }
          return {
            value: g,
            label: `${GROUP_LABEL[g]}${countSuffix}`,
          };
        });

        let listContent: ReactNode = null;
        if (group && group.items.length > 0) {
          listContent = (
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
          );
        } else if (group) {
          listContent = (
            <EmptyState
              title={EMPTY_COPY[tab].title}
              description={EMPTY_COPY[tab].description}
              action={
                <ButtonLink href={ROUTES.flights} variant="primary" size="sm">
                  Search flights
                </ButtonLink>
              }
            />
          );
        }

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
              {listContent}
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
