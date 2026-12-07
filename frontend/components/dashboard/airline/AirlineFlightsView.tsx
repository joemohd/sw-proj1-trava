"use client";

import "@/styles/role-workspace.css";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Button,
  DataTable,
  EmptyState,
  Pagination,
  SegmentedControl,
  SkeletonBlock,
  type DataTableColumn,
} from "@/components/ui";
import {
  ApiError,
  getMyAirline,
  listMyFlights,
  type FlightStatus,
  type ModeratorFlightItem,
  type MyAirlineProfile,
} from "@/lib/api";
import { formatShortDateUtc, parseLocalTime } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import {
  ErrorPanel,
  readUrlQueryParams,
  RolePageHeader,
  StatusBadge,
  syncUrlQueryParams,
} from "../shared";
import { CreateFlightDrawer } from "./CreateFlightDrawer";

/**
 * Airline Moderator Flights List (FLT-02, FLT-03, FLT-04, FLT-30, GEN-06).
 */
export function AirlineFlightsView() {
  const [airline, setAirline] = useState<MyAirlineProfile | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [hydrated, setHydrated] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [flights, setFlights] = useState<ModeratorFlightItem[]>([]);
  const [total, setTotal] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    const params = readUrlQueryParams();
    const initialStatus = params.get("status") ?? "all";
    const initialPage = Math.max(1, Number(params.get("page") ?? 1) || 1);
    void Promise.resolve().then(() => {
      setStatusFilter(initialStatus);
      setPage(initialPage);
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    syncUrlQueryParams({
      status: statusFilter === "all" ? "" : statusFilter,
      page,
    });
  }, [hydrated, statusFilter, page]);

  const loadFlights = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const [airlineRes, flightsRes] = await Promise.all([
          getMyAirline({ signal }),
          listMyFlights(
            {
              page,
              status:
                statusFilter === "all"
                  ? undefined
                  : (statusFilter as FlightStatus),
            },
            { signal },
          ),
        ]);
        if (signal?.aborted) return;
        setAirline(airlineRes);
        setFlights(flightsRes.items);
        setTotal(flightsRes.total);
        setError(null);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiError ? err.message : "Could not load flights.",
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [page, statusFilter],
  );

  useEffect(() => {
    if (!hydrated) return;
    const controller = new AbortController();
    void Promise.resolve().then(() => loadFlights(controller.signal));
    return () => controller.abort();
  }, [hydrated, loadFlights]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadFlights();
  };

  const columns: DataTableColumn<ModeratorFlightItem>[] = [
    {
      key: "number",
      header: "Flight",
      isRowHeader: true,
      render: (f) => (
        <Link
          href={`${ROUTES.airlineFlights}/${f.id}`}
          className="dash-card-title-link font-medium"
        >
          {airline?.iataCode}
          {f.number}
        </Link>
      ),
    },
    {
      key: "route",
      header: "Route",
      render: (f) => (
        <span className="code-mono">
          {f.departure.iataCode} → {f.arrival.iataCode}
        </span>
      ),
    },
    {
      key: "departure",
      header: "Departure (Local)",
      tabular: true,
      render: (f) => {
        const dep = parseLocalTime(f.departure.localTime);
        return (
          <div>
            <div>
              {formatShortDateUtc(f.departure.localTime)} · {dep.time}
            </div>
            <div className="text-xs text-text-muted">{f.departure.timeZone}</div>
          </div>
        );
      },
    },
    {
      key: "arrival",
      header: "Arrival (Local)",
      tabular: true,
      render: (f) => {
        const arr = parseLocalTime(f.arrival.localTime);
        return (
          <div>
            <div>
              {formatShortDateUtc(f.arrival.localTime)} · {arr.time}
            </div>
            <div className="text-xs text-text-muted">{f.arrival.timeZone}</div>
          </div>
        );
      },
    },
    {
      key: "cabins",
      header: "Cabins / Seats",
      tabular: true,
      render: (f) => {
        const totalSeats = f.cabins.reduce((s, c) => s + c.seatCount, 0);
        const avail = f.cabins.reduce((s, c) => s + c.availableSeats, 0);
        return (
          <div>
            <div>
              {avail} / {totalSeats} open
            </div>
            <div className="text-xs text-text-muted">
              {f.cabins.map((c) => c.name).join(", ")}
            </div>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      render: (f) => <StatusBadge status={f.status} />,
    },
    {
      key: "actions",
      header: "Manage",
      align: "actions",
      render: (f) => (
        <Link
          href={`${ROUTES.airlineFlights}/${f.id}`}
          className="dash-card-link"
        >
          Details & manifest
        </Link>
      ),
    },
  ];

  return (
    <AuthenticatedShell
      allowedRoles={["airline moderator"]}
      mainLabel="Airline flights management"
    >
      {() => (
        <div className="role-shell">
          <RolePageHeader
            kicker="Airline Operations · Flights"
            title="Flights Schedule"
            subtitle="All departure and arrival times are displayed in each airport's local time zone."
            actions={
              <Button
                variant="primary"
                size="sm"
                disabled={airline?.status === "deactivated"}
                onClick={() => setCreateOpen(true)}
              >
                Create flight
              </Button>
            }
          />

          <div className="role-workspace">
            <div className="app-container role-stack">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <SegmentedControl
                  name="flight-status"
                  label="Filter flights by status"
                  value={statusFilter}
                  onChange={(val) => {
                    setLoading(true);
                    setStatusFilter(val);
                    setPage(1);
                  }}
                  options={[
                    { value: "all", label: "All" },
                    { value: "scheduled", label: "Scheduled" },
                    { value: "departed", label: "Departed" },
                    { value: "cancelled", label: "Cancelled" },
                  ]}
                />
              </div>

              {loading ? (
                <SkeletonBlock className="role-skeleton-md" />
              ) : error ? (
                <ErrorPanel message={error} onRetry={handleRetry} />
              ) : (
                <>
                  <DataTable
                    columns={columns}
                    rows={flights}
                    getRowKey={(f) => f.id}
                    ariaLabel="Airline flights table"
                    emptyState={
                      <EmptyState
                        title="No flights found"
                        description="Create a scheduled flight or switch the status filter."
                      />
                    }
                  />
                  <Pagination
                    page={page}
                    totalItems={total}
                    onPageChange={(nextPage) => {
                      setLoading(true);
                      setPage(nextPage);
                    }}
                    ariaLabel="Flights pagination"
                  />
                </>
              )}
            </div>
          </div>

          <CreateFlightDrawer
            open={createOpen}
            onOpenChange={setCreateOpen}
            airline={airline}
            onCreated={() => {
              setPage(1);
              void loadFlights();
            }}
          />
        </div>
      )}
    </AuthenticatedShell>
  );
}
