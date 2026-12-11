"use client";

import "@/styles/role-workspace.css";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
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
import {
  ErrorPanel,
  ProviderDeactivatedBanner,
  RolePageHeader,
  StatusBadge,
} from "../shared";
import type { RoleDashboardProps } from "./types";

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
      if (signal?.aborted) {
        return;
      }
      const allScheduled = [...flightsRes.items];
      const totalFlightPages = Math.min(flightsRes.totalPages, 50);
      if (totalFlightPages > 1) {
        const pageNumbers = Array.from(
          { length: totalFlightPages - 1 },
          (_, idx) => idx + 2,
        );
        const extraPages = await Promise.allSettled(
          pageNumbers.map((pageNum) =>
            listMyFlights({ page: pageNum, status: "scheduled" }, { signal }),
          ),
        );
        if (signal?.aborted) {
          return;
        }
        for (const extra of extraPages) {
          if (extra.status === "fulfilled") {
            allScheduled.push(...extra.value.items);
          }
        }
      }
      const nowMs = Date.now();
      setAirline(airlineRes);
      setScheduledFlights(allScheduled);
      setScheduledTotal(flightsRes.total);
      setUpcomingCount(
        allScheduled.filter((f) => Date.parse(f.departure.timestamp) > nowMs)
          .length,
      );
      setError(null);
    } catch (err) {
      if (signal?.aborted) {
        return;
      }
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Could not load your airline overview.");
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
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

  let headerTitle = "Airline Desk";
  let headerSubtitle = `Signed in as ${user.fullName}`;
  let statusBadge: ReactNode = null;
  if (airline) {
    headerTitle = airline.name;
    headerSubtitle = `IATA / Code ${airline.iataCode} · Managed by ${user.fullName}`;
    statusBadge = <StatusBadge status={airline.status} />;
  }

  let deactivatedBanner: ReactNode = null;
  if (airline?.status === "deactivated") {
    deactivatedBanner = (
      <ProviderDeactivatedBanner
        provider="airline"
        providerName={airline.name}
      />
    );
  }

  let flightsContent: ReactNode;
  if (scheduledFlights.length === 0) {
    flightsContent = (
      <p className="dash-card-copy">
        No scheduled flights yet. Create your first flight to open
        cabins and seat inventory for travelers.
      </p>
    );
  } else {
    flightsContent = (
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
    );
  }

  let workspaceContent: ReactNode;
  if (loading) {
    workspaceContent = <SkeletonBlock className="role-skeleton-sm" />;
  } else if (error) {
    workspaceContent = <ErrorPanel message={error} onRetry={handleRetry} />;
  } else {
    workspaceContent = (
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
              delta: "Future scheduled departures",
            },
            {
              label: "Seats Remaining",
              value: totalSeatsRemaining.toLocaleString(),
              delta: "Across all scheduled flights",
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
            {flightsContent}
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
    );
  }

  return (
    <div
      className="role-shell"
      role="region"
      aria-label={`Airline moderator dashboard for ${user.username}`}
    >
      <RolePageHeader
        kicker="Airline Operations"
        title={headerTitle}
        subtitle={headerSubtitle}
        logoUrl={airline?.logoUrl}
        logoAlt={airline?.name}
        statusBadge={statusBadge}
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
        banner={deactivatedBanner}
      />

      <div className="role-workspace">
        <div className="app-container role-stack">{workspaceContent}</div>
      </div>
    </div>
  );
}
