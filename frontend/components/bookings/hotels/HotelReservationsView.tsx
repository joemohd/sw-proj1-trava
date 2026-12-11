"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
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

interface ReservationEmptyCopy {
  title: string;
  description: string;
}

const EMPTY_COPY: Record<ReservationTab, ReservationEmptyCopy> = {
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
  if (err instanceof ApiError && err.status < 500) {
    return err.messages[0] ?? "We couldn't load your reservations.";
  }
  return "We couldn't load your reservations. Please try again.";
}

export interface HotelReservationsViewProps {
  initialData: HotelReservationGroupsResponse | null;
}

export function HotelReservationsView({ initialData }: HotelReservationsViewProps) {
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<ReservationTab | null>(() => searchParams.get("tab") as ReservationTab | null);
  const [data, setData] = useState<HotelReservationGroupsResponse | null>(initialData);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!initialData);
  const [pages, setPages] = useState<Partial<Record<ReservationTab, number>>>({});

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

  useEffect(() => {
    if (initialData) {
      return;
    }
    let active = true;
    listMyHotelBookings({ cache: "no-store" })
      .then((result) => active && setData(result))
      .catch((err: unknown) => active && setError(loadErrorMessage(err)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [initialData]);

  let groups: ReturnType<typeof reservationGroups> = [];
  if (data) {
    groups = reservationGroups(data);
  }
  const requested = tab;
  let fallback: ReservationTab = "upcoming";
  if (groups.find((group) => group.key === "pendingPayment")) {
    fallback = "pendingPayment";
  }
  let activeKey: ReservationTab = fallback;
  if (requested && TAB_KEYS.includes(requested) && groups.some((group) => group.key === requested)) {
    activeKey = requested;
  }
  const active = groups.find((group) => group.key === activeKey);
  const page = pages[activeKey] ?? 1;
  const visible = active?.items.slice((page - 1) * RESERVATIONS_PAGE_SIZE, page * RESERVATIONS_PAGE_SIZE) ?? [];

  const selectTab = (next: ReservationTab) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  };

  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="My hotel reservations">
      {() => {
        let content: ReactNode;
        if (loading && !data) {
          content = <ReservationsSkeleton rows={3} inline />;
        } else if (error && !data) {
          content = (
            <div className="hotel-error-panel" role="alert">
              <p className="hotel-error-title">Reservations unavailable</p>
              <p className="hotel-error-copy">{error}</p>
              <Button type="button" variant="secondary" size="sm" onClick={() => void load()}>
                Try again
              </Button>
            </div>
          );
        } else {
          let listContent: ReactNode;
          if (visible.length === 0) {
            listContent = (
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
            );
          } else {
            listContent = (
              <ul className="hotel-reservation-list">
                {visible.map((reservation) => (
                  <li key={reservation.id}>
                    <ReservationCard reservation={reservation} />
                  </li>
                ))}
              </ul>
            );
          }

          content = (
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
                {listContent}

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
          );
        }

        return (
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

            {content}
          </div>
        );
      }}
    </AuthenticatedShell>
  );
}
