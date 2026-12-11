"use client";

import "@/styles/role-workspace.css";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Button,
  DataTable,
  DatePicker,
  EmptyState,
  FieldError,
  KpiDeck,
  SkeletonBlock,
  type DataTableColumn,
} from "@/components/ui";
import {
  ApiError,
  getAdminAnalytics,
  type AdminAnalyticsResponse,
  type ProviderAnalyticsRow,
} from "@/lib/api";
import { formatCents } from "@/lib/format";
import { ErrorPanel, RolePageHeader } from "../shared";

/**
 * Administrator Provider Bookings & Revenue Analytics (BON-01).
 */
export function AdminAnalyticsView() {
  const [fromInput, setFromInput] = useState("");
  const [toInput, setToInput] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");
  const [dateError, setDateError] = useState<string | undefined>(undefined);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<AdminAnalyticsResponse | null>(
    null,
  );

  const loadAnalytics = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await getAdminAnalytics(
          {
            from: appliedFrom || undefined,
            to: appliedTo || undefined,
          },
          { signal },
        );
        if (signal?.aborted) return;
        setAnalytics(res);
        setError(null);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Could not load analytics data.",
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [appliedFrom, appliedTo],
  );

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadAnalytics(controller.signal));
    return () => controller.abort();
  }, [loadAnalytics]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadAnalytics();
  };

  const handleApply = (e: FormEvent) => {
    e.preventDefault();
    if (fromInput && toInput && fromInput > toInput) {
      setDateError("Start date must be on or before end date.");
      return;
    }
    setDateError(undefined);
    setAppliedFrom(fromInput);
    setAppliedTo(toInput);
  };

  const makeColumns = (
    maxRevenue: number,
  ): DataTableColumn<ProviderAnalyticsRow>[] => [
    {
      key: "name",
      header: "Provider",
      isRowHeader: true,
      render: (r) => (
        <span className="font-medium text-text-primary">
          {r.name} {r.iataCode ? `(${r.iataCode})` : ""}
        </span>
      ),
    },
    {
      key: "bookingsCount",
      header: "Bookings",
      align: "numeric",
      render: (r) => r.bookingsCount.toLocaleString(),
    },
    {
      key: "revenue",
      header: "Revenue",
      align: "numeric",
      render: (r) => formatCents(r.revenue),
    },
    {
      key: "share",
      header: "Revenue Share",
      render: (r) => {
        const pct = maxRevenue > 0 ? Math.round((r.revenue / maxRevenue) * 100) : 0;
        return (
          <div
            className="analytics-bar-track"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${pct}% of top provider`}
          >
            <div className="analytics-bar-fill" style={{ width: `${pct}%` }} />
          </div>
        );
      },
    },
  ];

  const maxAirlineRev = Math.max(
    0,
    ...(analytics?.airlines.map((a) => a.revenue) ?? [0]),
  );
  const maxHotelRev = Math.max(
    0,
    ...(analytics?.hotels.map((h) => h.revenue) ?? [0]),
  );

  return (
    <AuthenticatedShell allowedRoles={["admin"]} mainLabel="Platform analytics">
      {() => (
        <div className="role-shell">
          <RolePageHeader
            kicker="Administration · Analytics"
            title="Provider Analytics"
            subtitle="Confirmed and completed bookings volume and revenue per airline and hotel provider."
          />

          <div className="role-workspace">
            <div className="app-container role-stack">
              <form className="role-filter-bar" onSubmit={handleApply}>
                <DatePicker
                  label="From"
                  value={fromInput}
                  rangeStart={fromInput}
                  rangeEnd={toInput}
                  clearable
                  placeholder="Start date"
                  onChange={(val) => {
                    setFromInput(val);
                    if (dateError) setDateError(undefined);
                  }}
                  fieldClassName="role-filter-field-sm"
                />
                <DatePicker
                  label="To"
                  value={toInput}
                  min={fromInput || undefined}
                  rangeStart={fromInput}
                  rangeEnd={toInput}
                  clearable
                  placeholder="End date"
                  onChange={(val) => {
                    setToInput(val);
                    if (dateError) setDateError(undefined);
                  }}
                  fieldClassName="role-filter-field-sm"
                />
                <Button type="submit" variant="primary" size="sm">
                  Update range
                </Button>
                {(appliedFrom || appliedTo) && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setFromInput("");
                      setToInput("");
                      setAppliedFrom("");
                      setAppliedTo("");
                      setDateError(undefined);
                    }}
                  >
                    All time
                  </Button>
                )}
              </form>
              <FieldError message={dateError} />

              {loading ? (
                <SkeletonBlock className="role-skeleton-lg" />
              ) : error ? (
                <ErrorPanel message={error} onRetry={handleRetry} />
              ) : analytics ? (
                <>
                  <KpiDeck
                    ariaLabel="Platform revenue summary"
                    items={[
                      {
                        label: "Total Revenue",
                        value: formatCents(analytics.summary.totalRevenue),
                        delta: `${analytics.summary.totalBookings} paid bookings`,
                      },
                      {
                        label: "Flight Revenue",
                        value: formatCents(analytics.summary.flightRevenue),
                        delta: `${analytics.summary.flightBookings} flight bookings`,
                      },
                      {
                        label: "Hotel Revenue",
                        value: formatCents(analytics.summary.hotelRevenue),
                        delta: `${analytics.summary.hotelBookings} hotel reservations`,
                      },
                    ]}
                  />

                  <section className="role-panel">
                    <div className="role-panel-head">
                      <div>
                        <h2 className="role-panel-title">Airlines</h2>
                        <p className="role-panel-desc">
                          Confirmed and completed flight bookings ranked by revenue.
                        </p>
                      </div>
                    </div>
                    <DataTable
                      columns={makeColumns(maxAirlineRev)}
                      rows={analytics.airlines}
                      getRowKey={(r) => r.providerId}
                      ariaLabel="Airline analytics table"
                      emptyState={
                        <EmptyState
                          title="No airline data"
                          description="No airlines registered for this period."
                        />
                      }
                    />
                  </section>

                  <section className="role-panel">
                    <div className="role-panel-head">
                      <div>
                        <h2 className="role-panel-title">Hotels</h2>
                        <p className="role-panel-desc">
                          Confirmed and completed hotel reservations ranked by revenue.
                        </p>
                      </div>
                    </div>
                    <DataTable
                      columns={makeColumns(maxHotelRev)}
                      rows={analytics.hotels}
                      getRowKey={(r) => r.providerId}
                      ariaLabel="Hotel analytics table"
                      emptyState={
                        <EmptyState
                          title="No hotel data"
                          description="No hotels registered for this period."
                        />
                      }
                    />
                  </section>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </AuthenticatedShell>
  );
}
