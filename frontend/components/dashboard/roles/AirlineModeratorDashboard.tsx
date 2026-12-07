"use client";

import "@/styles/customer-dashboard.css";
import "@/styles/role-workspace.css";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ButtonLink,
  CalendarIcon,
  KpiDeck,
  PlaneIcon,
  SkeletonBlock,
  WalletIcon,
} from "@/components/ui";
import {
  ApiError,
  getMyAirline,
  listMyFlights,
  type ModeratorFlightItem,
  type MyAirlineProfile,
} from "@/lib/api";
import { formatShortDateUtc, parseLocalTime } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { DashboardCard } from "../DashboardCard";
import { ErrorPanel, RolePageHeader, StatusBadge } from "../shared";
import type { RoleDashboardProps } from "./types";

/**
 * Airline Moderator Overview Dashboard (FLT-01, FLT-03, FLT-30).
 */
export function AirlineModeratorDashboard({ user }: RoleDashboardProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [airline, setAirline] = useState<MyAirlineProfile | null>(null);
  const [scheduledFlights, setScheduledFlights] = useState<
    ModeratorFlightItem[]
  >([]);
  const [scheduledTotal, setScheduledTotal] = useState(0);
  const [upcomingCount, setUpcomingCount] = useState(0);

  const loadOverview = useCallback(async (signal?: AbortSignal) => {
    try {
      const [airlineRes, flightsRes] = await Promise.all([
        getMyAirline({ signal }),
        listMyFlights({ page: 1, status: "scheduled" }, { signal }),
      ]);
      if (signal?.aborted) return;
      const nowMs = Date.now();
      setAirline(airlineRes);
      setScheduledFlights(flightsRes.items);
      setScheduledTotal(flightsRes.total);
      setUpcomingCount(
        flightsRes.items.filter(
          (f) => Date.parse(f.departure.timestamp) > nowMs,
        ).length,
      );
      setError(null);
    } catch (err) {
      if (signal?.aborted) return;
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not load your airline overview.",
      );
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadOverview(controller.signal));
    return () => controller.abort();
  }, [loadOverview]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadOverview();
  };

  const totalSeatsRemaining = scheduledFlights.reduce(
    (sum, flight) =>
      sum + flight.cabins.reduce((cSum, c) => cSum + c.availableSeats, 0),
    0,
  );

  return (
    <div
      className="role-shell"
      aria-label={`Airline moderator dashboard for ${user.username}`}
    >
      <RolePageHeader
        kicker="Airline Operations"
        title={airline ? airline.name : "Airline Desk"}
        subtitle={
          airline
            ? `IATA / Code ${airline.iataCode} · Managed by ${user.fullName}`
            : `Signed in as ${user.fullName}`
        }
        logoUrl={airline?.logoUrl}
        logoAlt={airline?.name}
        statusBadge={airline ? <StatusBadge status={airline.status} /> : null}
        actions={
          <>
            <ButtonLink href={ROUTES.airlinePolicies} variant="secondary" size="sm">
              Policies
            </ButtonLink>
            <ButtonLink href={ROUTES.airlineProfile} variant="secondary" size="sm">
              Edit profile
            </ButtonLink>
            <ButtonLink href={ROUTES.airlineFlights} variant="primary" size="sm">
              Manage flights
            </ButtonLink>
          </>
        }
        banner={
          airline?.status === "deactivated" ? (
            <div className="role-banner" data-tone="warning" role="alert">
              <span>
                <strong>This airline is currently deactivated by an administrator.</strong>{" "}
                Listings are hidden from public search and new flight creation is
                disabled. Existing Confirmed bookings remain valid.
              </span>
            </div>
          ) : null
        }
      />

      <div className="role-workspace">
        <div className="app-container role-stack">
          {loading ? (
            <SkeletonBlock className="role-skeleton-sm" />
          ) : error ? (
            <ErrorPanel message={error} onRetry={handleRetry} />
          ) : (
            <>
              <KpiDeck
                ariaLabel="Airline operational metrics"
                items={[
                  {
                    label: "Scheduled Flights",
                    value: scheduledTotal.toLocaleString(),
                    delta: "Active departures on schedule",
                  },
                  {
                    label: "Upcoming Departures",
                    value: upcomingCount.toLocaleString(),
                    delta: "On current page",
                  },
                  {
                    label: "Seats Remaining",
                    value: totalSeatsRemaining.toLocaleString(),
                    delta: "Across listed scheduled flights",
                  },
                ]}
              />

              <div className="role-split-asymmetric">
                <DashboardCard
                  kicker="Upcoming Flights"
                  icon={<PlaneIcon size={15} />}
                  headerLink={{
                    href: ROUTES.airlineFlights,
                    label: "All flights",
                  }}
                  footer={
                    <Link
                      href={ROUTES.airlineFlights}
                      className="dash-card-link-quiet"
                    >
                      Create a new flight or filter by status
                    </Link>
                  }
                >
                  {scheduledFlights.length === 0 ? (
                    <p className="dash-card-copy">
                      No scheduled flights yet. Create your first flight to open
                      cabins and seat inventory for travellers.
                    </p>
                  ) : (
                    <ul className="role-mini-list">
                      {scheduledFlights.slice(0, 6).map((flight) => {
                        const dep = parseLocalTime(flight.departure.localTime);
                        const arr = parseLocalTime(flight.arrival.localTime);
                        const remaining = flight.cabins.reduce(
                          (s, c) => s + c.availableSeats,
                          0,
                        );
                        return (
                          <li key={flight.id} className="role-mini-item">
                            <div className="min-w-0 flex-1">
                              <Link
                                href={`${ROUTES.airlineFlights}/${flight.id}`}
                                className="dash-card-title-link font-medium"
                              >
                                {airline?.iataCode}
                                {flight.number} · {flight.departure.iataCode} →{" "}
                                {flight.arrival.iataCode}
                              </Link>
                              <div className="role-mini-meta">
                                {formatShortDateUtc(flight.departure.localTime)}{" "}
                                {dep.time} ({flight.departure.timeZone}) →{" "}
                                {arr.time} ({flight.arrival.timeZone})
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-xs font-medium tabular-val text-text-primary">
                                {remaining} seats left
                              </div>
                              <StatusBadge status={flight.status} />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </DashboardCard>

                <div className="role-stack">
                  <DashboardCard
                    kicker="Airline Profile"
                    icon={<CalendarIcon size={15} />}
                    headerLink={{
                      href: ROUTES.airlineProfile,
                      label: "Edit profile",
                    }}
                  >
                    <p className="dash-card-copy">
                      Keep your airline display name, IATA code, and carrier logo
                      up to date for flight search and passenger e-tickets.
                    </p>
                  </DashboardCard>

                  <DashboardCard
                    kicker="Baggage & Cancellation"
                    icon={<WalletIcon size={15} />}
                    headerLink={{
                      href: ROUTES.airlinePolicies,
                      label: "Configure policies",
                    }}
                  >
                    <p className="dash-card-copy">
                      Set extra baggage fees, per-passenger baggage limits, and
                      day-threshold cancellation refund tiers.
                    </p>
                  </DashboardCard>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
