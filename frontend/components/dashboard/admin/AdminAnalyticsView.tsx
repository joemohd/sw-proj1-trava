"use client";

import "@/styles/role-workspace.css";
import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Button,
  DataTable,
  DatePicker,
  EmptyState,
  FieldError,
  KpiDeck,
  Pagination,
  SkeletonBlock,
  type DataTableColumn,
} from "@/components/ui";
import {
  ApiError,
  getAdminAnalytics,
  type AdminAnalyticsResponse,
  type ProviderAnalyticsRow,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { DESIGN_TOKENS } from "@/lib/design-tokens";
import { formatCents } from "@/lib/format";
import { ErrorPanel, RolePageHeader } from "../shared";

type DateRangePresetKey = "7d" | "30d" | "90d" | "ytd" | "all";

interface DateRangePresetOption {
  key: DateRangePresetKey;
  label: string;
}

interface ComputedDateRange {
  from: string;
  to: string;
}

const DATE_RANGE_PRESETS: readonly DateRangePresetOption[] = [
  { key: "7d", label: "7D" },
  { key: "30d", label: "30D" },
  { key: "90d", label: "90D" },
  { key: "ytd", label: "YTD" },
  { key: "all", label: "All time" },
];

function toLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getPresetRange(key: DateRangePresetKey): ComputedDateRange {
  if (key === "all") {
    return { from: "", to: "" };
  }
  const today = new Date();
  const to = toLocalIsoDate(today);
  if (key === "ytd") {
    return { from: `${today.getFullYear()}-01-01`, to };
  }
  let days = 30;
  if (key === "7d") {
    days = 7;
  } else if (key === "90d") {
    days = 90;
  }
  const start = new Date(today);
  start.setDate(start.getDate() - days);
  return { from: toLocalIsoDate(start), to };
}

export function AdminAnalyticsView() {
  const [fromInput, setFromInput] = useState("");
  const [toInput, setToInput] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");
  const [activePreset, setActivePreset] = useState<DateRangePresetKey | null>(
    "all",
  );
  const [dateError, setDateError] = useState<string | undefined>(undefined);
  const [airlinesPage, setAirlinesPage] = useState(1);
  const [hotelsPage, setHotelsPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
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
        if (signal?.aborted) {
          return;
        }
        setAnalytics(res);
        setError(null);
      } catch (err) {
        if (signal?.aborted) {
          return;
        }
        let errorMessage = "Could not load analytics data.";
        if (err instanceof ApiError) {
          errorMessage = err.message;
        }
        setError(errorMessage);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setUpdating(false);
        }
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
    if (fromInput !== appliedFrom || toInput !== appliedTo) {
      setUpdating(true);
    }
    setAppliedFrom(fromInput);
    setAppliedTo(toInput);
    if (!fromInput && !toInput) {
      setActivePreset("all");
    } else {
      setActivePreset(null);
    }
    setAirlinesPage(1);
    setHotelsPage(1);
  };

  const handleSelectPreset = (key: DateRangePresetKey) => {
    const range = getPresetRange(key);
    setDateError(undefined);
    setFromInput(range.from);
    setToInput(range.to);
    setActivePreset(key);
    setAirlinesPage(1);
    setHotelsPage(1);
    if (range.from !== appliedFrom || range.to !== appliedTo) {
      setUpdating(true);
      setAppliedFrom(range.from);
      setAppliedTo(range.to);
    }
  };

  const makeColumns = (
    categoryTotal: number,
  ): DataTableColumn<ProviderAnalyticsRow>[] => [
    {
      key: "name",
      header: "Provider",
      isRowHeader: true,
      render: (r) => {
        let iataSuffix = "";
        if (r.iataCode) {
          iataSuffix = ` (${r.iataCode})`;
        }
        return (
          <span className="font-medium text-text-primary">
            {r.name}
            {iataSuffix}
          </span>
        );
      },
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
        let pct = 0;
        if (categoryTotal > 0) {
          pct = Math.round((r.revenue / categoryTotal) * 100);
        }
        return (
          <div className="analytics-share-cell">
            <div
              className="analytics-bar-track"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${pct}% of category revenue`}
            >
              <div className="analytics-bar-fill" style={{ width: `${pct}%` }} />
            </div>
            <span className="analytics-share-pct tabular-val">{pct}%</span>
          </div>
        );
      },
    },
  ];

  const pageSize = DESIGN_TOKENS.DEFAULT_PAGE_SIZE;

  let analyticsContent: ReactNode = null;
  if (loading) {
    analyticsContent = <SkeletonBlock className="role-skeleton-lg" />;
  } else if (error) {
    analyticsContent = <ErrorPanel message={error} onRetry={handleRetry} />;
  } else if (analytics) {
    const airlineCategoryTotal = analytics.airlines.reduce(
      (sum, row) => sum + row.revenue,
      0,
    );
    const hotelCategoryTotal = analytics.hotels.reduce(
      (sum, row) => sum + row.revenue,
      0,
    );

    const safeAirlinesPage = Math.min(
      airlinesPage,
      Math.max(1, Math.ceil(analytics.airlines.length / pageSize)),
    );
    const pagedAirlines = analytics.airlines.slice(
      (safeAirlinesPage - 1) * pageSize,
      safeAirlinesPage * pageSize,
    );

    const safeHotelsPage = Math.min(
      hotelsPage,
      Math.max(1, Math.ceil(analytics.hotels.length / pageSize)),
    );
    const pagedHotels = analytics.hotels.slice(
      (safeHotelsPage - 1) * pageSize,
      safeHotelsPage * pageSize,
    );

    analyticsContent = (
      <div
        className={cn("role-stack", updating && "role-table-updating")}
        aria-busy={updating}
      >
        {updating && (
          <div
            className="role-updating-indicator"
            role="status"
            aria-live="polite"
          >
            Updating…
          </div>
        )}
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
            columns={makeColumns(airlineCategoryTotal)}
            rows={pagedAirlines}
            getRowKey={(r) => r.providerId}
            ariaLabel="Airline analytics table"
            stackOnMobile
            emptyState={
              <EmptyState
                title="No airline data"
                description="No airlines registered for this period."
              />
            }
          />
          {analytics.airlines.length > pageSize && (
            <div className="mt-4">
              <Pagination
                page={safeAirlinesPage}
                totalItems={analytics.airlines.length}
                pageSize={pageSize}
                onPageChange={setAirlinesPage}
                ariaLabel="Airline analytics pagination"
              />
            </div>
          )}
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
            columns={makeColumns(hotelCategoryTotal)}
            rows={pagedHotels}
            getRowKey={(r) => r.providerId}
            ariaLabel="Hotel analytics table"
            stackOnMobile
            emptyState={
              <EmptyState
                title="No hotel data"
                description="No hotels registered for this period."
              />
            }
          />
          {analytics.hotels.length > pageSize && (
            <div className="mt-4">
              <Pagination
                page={safeHotelsPage}
                totalItems={analytics.hotels.length}
                pageSize={pageSize}
                onPageChange={setHotelsPage}
                ariaLabel="Hotel analytics pagination"
              />
            </div>
          )}
        </section>
      </div>
    );
  }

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
                <div
                  className="role-preset-group"
                  role="group"
                  aria-label="Quick date range presets"
                >
                  {DATE_RANGE_PRESETS.map((preset) => {
                    const isActive = activePreset === preset.key;
                    let presetVariant: "primary" | "secondary" = "secondary";
                    if (isActive) {
                      presetVariant = "primary";
                    }
                    return (
                      <Button
                        key={preset.key}
                        type="button"
                        variant={presetVariant}
                        size="sm"
                        aria-pressed={isActive}
                        onClick={() => handleSelectPreset(preset.key)}
                      >
                        {preset.label}
                      </Button>
                    );
                  })}
                </div>
                <DatePicker
                  label="From"
                  value={fromInput}
                  rangeStart={fromInput}
                  rangeEnd={toInput}
                  clearable
                  placeholder="Start date"
                  onChange={(val) => {
                    setFromInput(val);
                    if (dateError) {
                      setDateError(undefined);
                    }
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
                    if (dateError) {
                      setDateError(undefined);
                    }
                  }}
                  fieldClassName="role-filter-field-sm"
                />
                <Button type="submit" variant="primary" size="sm">
                  Update range
                </Button>
              </form>
              <FieldError message={dateError} />

              {analyticsContent}
            </div>
          </div>
        </div>
      )}
    </AuthenticatedShell>
  );
}
