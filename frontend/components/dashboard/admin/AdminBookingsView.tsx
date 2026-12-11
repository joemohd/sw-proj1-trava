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
  Pagination,
  SegmentedControl,
  SkeletonBlock,
  Tag,
  type DataTableColumn,
} from "@/components/ui";
import {
  ApiError,
  BOOKING_STATUS_OPTIONS,
  listAdminBookings,
  type AdminBookingItem,
  type AdminBookingType,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatCents, formatShortDateUtc } from "@/lib/format";
import {
  DropdownSelect,
  ErrorPanel,
  readUrlQueryParams,
  RolePageHeader,
  StatusBadge,
  syncUrlQueryParams,
} from "../shared";

const TYPE_OPTIONS = [
  { value: "", label: "All" },
  { value: "flight", label: "Flights" },
  { value: "hotel", label: "Hotels" },
];

export function AdminBookingsView() {
  const [page, setPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [fromInput, setFromInput] = useState("");
  const [toInput, setToInput] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");
  const [dateError, setDateError] = useState<string | undefined>(undefined);
  const [hydrated, setHydrated] = useState(false);

  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bookings, setBookings] = useState<AdminBookingItem[]>([]);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    const params = readUrlQueryParams();
    const initialPage = Math.max(1, Number(params.get("page") ?? 1) || 1);
    const initialType = params.get("type") ?? "";
    const initialStatus = params.get("status") ?? "";
    const initialFrom = params.get("from") ?? "";
    const initialTo = params.get("to") ?? "";
    void Promise.resolve().then(() => {
      setPage(initialPage);
      setTypeFilter(initialType);
      setStatusFilter(initialStatus);
      setFromInput(initialFrom);
      setToInput(initialTo);
      setAppliedFrom(initialFrom);
      setAppliedTo(initialTo);
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    syncUrlQueryParams({
      page,
      type: typeFilter,
      status: statusFilter,
      from: appliedFrom,
      to: appliedTo,
    });
  }, [hydrated, page, typeFilter, statusFilter, appliedFrom, appliedTo]);

  const loadBookings = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await listAdminBookings(
          {
            page,
            type: (typeFilter || undefined) as AdminBookingType | undefined,
            status: statusFilter || undefined,
            from: appliedFrom || undefined,
            to: appliedTo || undefined,
          },
          { signal },
        );
        if (signal?.aborted) {
          return;
        }
        setBookings(res.items);
        setTotal(res.total);
        setError(null);
      } catch (err) {
        if (signal?.aborted) {
          return;
        }
        let errorMessage = "Could not load platform bookings.";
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
    [page, typeFilter, statusFilter, appliedFrom, appliedTo],
  );

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    const controller = new AbortController();
    void Promise.resolve().then(() => loadBookings(controller.signal));

    return () => controller.abort();
  }, [hydrated, loadBookings]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadBookings();
  };

  const handleResetFilters = () => {
    setUpdating(true);
    setTypeFilter("");
    setStatusFilter("");
    setFromInput("");
    setToInput("");
    setAppliedFrom("");
    setAppliedTo("");
    setDateError(undefined);
    setPage(1);
  };

  const handleApplyDates = (e: FormEvent) => {
    e.preventDefault();
    if (fromInput && toInput && fromInput > toInput) {
      setDateError("Start date must be on or before end date.");
      return;
    }
    setDateError(undefined);
    if (fromInput !== appliedFrom || toInput !== appliedTo || page !== 1) {
      setUpdating(true);
    }
    setPage(1);
    setAppliedFrom(fromInput);
    setAppliedTo(toInput);
  };

  const hasActiveFilters = Boolean(
    typeFilter || statusFilter || appliedFrom || appliedTo,
  );

  const columns: DataTableColumn<AdminBookingItem>[] = [
    {
      key: "reference",
      header: "Reference",
      isRowHeader: true,
      render: (b) => (
        <span className="code-mono">{b.reference ?? b.id.slice(-8)}</span>
      ),
    },
    {
      key: "type",
      header: "Type",
      render: (b) => <Tag>{b.type}</Tag>,
    },
    {
      key: "user",
      header: "Traveller",
      render: (b) => {
        if (b.user) {
          return (
            <div>
              <div className="text-sm text-text-primary">{b.user.fullName}</div>
              <div className="text-xs text-text-muted">{b.user.emailAddress}</div>
            </div>
          );
        }
        return <span className="text-xs text-text-muted">Deleted user</span>;
      },
    },
    {
      key: "provider",
      header: "Provider",
      render: (b) => b.provider?.name ?? "—",
    },
    {
      key: "dates",
      header: "Travel / Stay Dates",
      tabular: true,
      render: (b) => {
        let start = "—";
        if (b.dates.startDate) {
          start = formatShortDateUtc(b.dates.startDate);
        }
        let end = "";
        if (b.dates.endDate) {
          end = formatShortDateUtc(b.dates.endDate);
        }
        if (end && end !== start) {
          return `${start} → ${end}`;
        }
        return start;
      },
    },
    {
      key: "amount",
      header: "Amount",
      align: "numeric",
      render: (b) => formatCents(b.amount),
    },
    {
      key: "status",
      header: "Status",
      render: (b) => <StatusBadge status={b.status} />,
    },
  ];

  let emptyAction: ReactNode = null;
  if (hasActiveFilters) {
    emptyAction = (
      <Button variant="secondary" size="sm" onClick={handleResetFilters}>
        Reset filters
      </Button>
    );
  }

  let bookingsContent: ReactNode;
  if (loading) {
    bookingsContent = <SkeletonBlock className="role-skeleton-md" />;
  } else if (error) {
    bookingsContent = <ErrorPanel message={error} onRetry={handleRetry} />;
  } else {
    bookingsContent = (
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
        <DataTable
          columns={columns}
          rows={bookings}
          getRowKey={(b) => b.id}
          ariaLabel="Platform bookings table"
          stackOnMobile
          emptyState={
            <EmptyState
              title="No bookings match these filters"
              description="Adjust the type, status, or date range to inspect other bookings."
              action={emptyAction}
            />
          }
        />
        <Pagination
          page={page}
          totalItems={total}
          onPageChange={(nextPage) => {
            setUpdating(true);
            setPage(nextPage);
          }}
          ariaLabel="Bookings pagination"
        />
      </div>
    );
  }

  return (
    <AuthenticatedShell allowedRoles={["admin"]} mainLabel="Platform bookings">
      {() => (
        <div className="role-shell">
          <RolePageHeader
            kicker="Administration · Bookings"
            title="Platform Bookings"
            subtitle="Read-only inspection of all flight bookings and hotel reservations across Trava (single platform currency)."
          />

          <div className="role-workspace">
            <div className="app-container role-stack">
              <form className="role-filter-bar" onSubmit={handleApplyDates}>
                <SegmentedControl
                  name="admin-booking-type"
                  label="Booking type"
                  options={TYPE_OPTIONS}
                  value={typeFilter}
                  onChange={(val) => {
                    setUpdating(true);
                    setTypeFilter(val);
                    setPage(1);
                  }}
                />
                <DropdownSelect
                  label="Status"
                  options={BOOKING_STATUS_OPTIONS}
                  value={statusFilter}
                  onChange={(val) => {
                    setUpdating(true);
                    setStatusFilter(val);
                    setPage(1);
                  }}
                  fieldClassName="role-filter-field-sm"
                />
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
                  Apply dates
                </Button>
                {hasActiveFilters && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleResetFilters}
                  >
                    Reset
                  </Button>
                )}
              </form>
              <FieldError message={dateError} />

              {bookingsContent}
            </div>
          </div>
        </div>
      )}
    </AuthenticatedShell>
  );
}
