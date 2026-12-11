"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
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
import { ApiError, listMyHotelBookings, type HotelReservationGroupsResponse } from "@/lib/api";
import {
  RESERVATIONS_PAGE_SIZE,
  reservationGroups,
  type ReservationTab,
} from "@/lib/hotels/reservations";
import { ROUTES } from "@/lib/routes";
import { ReservationCard } from "./ReservationCard";
import { ReservationsSkeleton } from "./ReservationsSkeleton";

const EMPTY_COPY: Record<ReservationTab, { title: string; description: string }> = {
  pendingPayment: {
    title: "Nothing waiting for payment",
    description: "Rooms you reserve are held here for 10 minutes while you pay.",
  },
  upcoming: {
    title: "No upcoming stays",
    description: "When you book a hotel, your stay appears here until check-out.",
  },
  past: {
    title: "No past stays yet",
    description: "Completed stays show here, and you can review them.",
  },
  cancelled: {
    title: "Nothing cancelled",
    description: "Cancelled reservations and holds that ran out show here.",
  },
};

const TAB_KEYS: ReservationTab[] = ["pendingPayment", "upcoming", "past", "cancelled"];

function loadErrorMessage(err: unknown): string {
  return err instanceof ApiError && err.status < 500
    ? (err.messages[0] ?? "We couldn't load your reservations.")
    : "We couldn't load your reservations. Please try again.";
}

export interface HotelReservationsViewProps {
  /** Server-rendered list; null when the server couldn't load it. */
  initialData: HotelReservationGroupsResponse | null;
}

/**
 * My hotel reservations (HTL-20): Upcoming / Past / Cancelled, plus Pending
 * payment when the backend sends that group, 10 per page (GEN-05).
 */
export function HotelReservationsView({ initialData }: HotelReservationsViewProps) {
  const searchParams = useSearchParams();
  // Local state so switching tabs is instant; the URL follows via history.replaceState.
  const [tab, setTab] = useState<ReservationTab | null>(() => searchParams.get("tab") as ReservationTab | null);
  const [data, setData] = useState<HotelReservationGroupsResponse | null>(initialData);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!initialData);
  const [pages, setPages] = useState<Partial<Record<ReservationTab, number>>>({});

  // Retry button (event handler).
  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await listMyHotelBookings({ cache: "no-store" }));
    } catch (err) {
      setError(loadErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // The server couldn't load the list (e.g. expired access token): load it in the
  // browser, where apiFetch can refresh the session. `loading` already starts true.
  useEffect(() => {
    if (initialData) return;
    let active = true;
    listMyHotelBookings({ cache: "no-store" })
      .then((result) => active && setData(result))
      .catch((err: unknown) => active && setError(loadErrorMessage(err)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [initialData]);

  const groups = data ? reservationGroups(data) : [];
  const requested = tab;
  const fallback = groups.find((group) => group.key === "pendingPayment") ? "pendingPayment" : "upcoming";
  const activeKey: ReservationTab =
    requested && TAB_KEYS.includes(requested) && groups.some((group) => group.key === requested) ? requested : fallback;
  const active = groups.find((group) => group.key === activeKey);
  const page = pages[activeKey] ?? 1;
  const visible = active?.items.slice((page - 1) * RESERVATIONS_PAGE_SIZE, page * RESERVATIONS_PAGE_SIZE) ?? [];

  const selectTab = (next: ReservationTab) => {
    setTab(next);
    // Keeps ?tab= shareable and restorable without a server round trip
    // (Next integrates replaceState with its router; see guides/single-page-applications.md).
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  };

  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="My hotel reservations">
      {() => (
        <div className="app-container hotel-bookings-page">
          <header className="hotel-bookings-header">
            <div className="hotel-bookings-header-copy">
              <Eyebrow>Bookings</Eyebrow>
              <Heading as="h1">Hotel reservations</Heading>
              <Prose variant="lead" className="m-0">
                Your stays, from rooms on hold to trips you&apos;ve already taken.
              </Prose>
            </div>
            <ButtonLink href={ROUTES.hotels} variant="secondary" size="sm">
              Search hotels
            </ButtonLink>
          </header>

          {loading && !data ? (
            <ReservationsSkeleton rows={3} inline />
          ) : error && !data ? (
            <div className="hotel-error-panel" role="alert">
              <p className="hotel-error-title">Reservations unavailable</p>
              <p className="hotel-error-copy">{error}</p>
              <Button type="button" variant="secondary" size="sm" onClick={() => void load()}>
                Try again
              </Button>
            </div>
          ) : (
            <>
              <SegmentedControl<ReservationTab>
                label="Show reservations"
                name="reservation-tab"
                className="hotel-bookings-tabs"
                options={groups.map((group) => ({
                  value: group.key,
                  label: `${group.label} (${group.items.length})`,
                }))}
                value={activeKey}
                onChange={selectTab}
              />

              <section aria-label={`${active?.label ?? ""} reservations`} aria-live="polite">
                {visible.length === 0 ? (
                  <EmptyState
                    className="hotel-results-empty"
                    title={EMPTY_COPY[activeKey].title}
                    description={EMPTY_COPY[activeKey].description}
                    action={
                      <ButtonLink href={ROUTES.hotels} variant="secondary" size="sm">
                        Browse hotels
                      </ButtonLink>
                    }
                  />
                ) : (
                  <ul className="hotel-reservation-list">
                    {visible.map((reservation) => (
                      <li key={reservation.id}>
                        <ReservationCard reservation={reservation} />
                      </li>
                    ))}
                  </ul>
                )}

                {active && active.items.length > RESERVATIONS_PAGE_SIZE && (
                  <div className="hotel-pagination">
                    <Pagination
                      page={page}
                      totalItems={active.items.length}
                      pageSize={RESERVATIONS_PAGE_SIZE}
                      onPageChange={(next) => setPages((prev) => ({ ...prev, [activeKey]: next }))}
                      ariaLabel={`${active.label} pages`}
                    />
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}
    </AuthenticatedShell>
  );
}
