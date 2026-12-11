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
  SkeletonBlock,
  Tag,
  type DataTableColumn,
} from "@/components/ui";
import {
  ApiError,
  getHotelAvailability,
  getMyHotel,
  type HotelAvailabilityResponse,
  type RoomAvailabilityStatusItem,
} from "@/lib/api";
import { formatCents } from "@/lib/format";
import { ErrorPanel, RolePageHeader, StatusBadge } from "../shared";

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function HotelAvailabilityView() {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [appliedStart, setAppliedStart] = useState("");
  const [appliedEnd, setAppliedEnd] = useState("");
  const [dateError, setDateError] = useState<string | undefined>(undefined);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [availability, setAvailability] =
    useState<HotelAvailabilityResponse | null>(null);

  useEffect(() => {
    const today = new Date();
    const nextWeek = new Date(today);
    nextWeek.setDate(nextWeek.getDate() + 7);
    const start = toIsoDate(today);
    const end = toIsoDate(nextWeek);
    void Promise.resolve().then(() => {
      setStartDate(start);
      setEndDate(end);
      setAppliedStart(start);
      setAppliedEnd(end);
    });
  }, []);

  const loadAvailability = useCallback(
    async (signal?: AbortSignal) => {
      if (!appliedStart || !appliedEnd) {
        return;
      }
      try {
        const myHotel = await getMyHotel({ signal });
        const res = await getHotelAvailability(
          myHotel.id,
          appliedStart,
          appliedEnd,
          { signal },
        );
        if (signal?.aborted) {
          return;
        }
        setAvailability(res);
        setError(null);
      } catch (err) {
        if (signal?.aborted) {
          return;
        }
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError("Could not load availability overview.");
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [appliedStart, appliedEnd],
  );

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadAvailability(controller.signal));
    return () => controller.abort();
  }, [loadAvailability]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadAvailability();
  };

  const handleApply = (e: FormEvent) => {
    e.preventDefault();
    if (!startDate || !endDate || endDate <= startDate) {
      setDateError("End date must be after start date.");
      return;
    }
    setDateError(undefined);
    setAppliedStart(startDate);
    setAppliedEnd(endDate);
  };

  const columns: DataTableColumn<RoomAvailabilityStatusItem>[] = [
    {
      key: "number",
      header: "Room",
      isRowHeader: true,
      render: (r) => (
        <div className="flex items-center gap-2">
          <span className="code-mono">#{r.number}</span>
          {r.deactivated && <Tag>Deactivated</Tag>}
        </div>
      ),
    },
    {
      key: "type",
      header: "Type",
      render: (r) => r.type ?? "Standard",
    },
    {
      key: "price",
      header: "Rate / Night",
      align: "numeric",
      render: (r) => formatCents(r.pricePerNight),
    },
    {
      key: "status",
      header: "Range Status",
      render: (r) => <StatusBadge status={r.availabilityStatus} />,
    },
    {
      key: "reference",
      header: "Reservation Reference",
      render: (r) => {
        if (r.reservationReference) {
          return <span className="code-mono">{r.reservationReference}</span>;
        }
        return <span className="text-xs text-text-muted">—</span>;
      },
    },
  ];

  return (
    <AuthenticatedShell
      allowedRoles={["hotel moderator"]}
      mainLabel="Hotel availability overview"
    >
      {() => {
        let availabilityContent: ReactNode;
        if (loading) {
          availabilityContent = <SkeletonBlock className="role-skeleton-md" />;
        } else if (error) {
          availabilityContent = (
            <ErrorPanel message={error} onRetry={handleRetry} />
          );
        } else {
          availabilityContent = (
            <DataTable
              columns={columns}
              rows={availability?.rooms ?? []}
              getRowKey={(r) => r.id}
              ariaLabel="Hotel room availability table"
              emptyState={
                <EmptyState
                  title="No rooms found"
                  description="Add rooms to your hotel to inspect their availability."
                />
              }
            />
          );
        }

        return (
          <div className="role-shell">
            <RolePageHeader
              kicker="Hotel Operations · Availability"
              title="Availability Overview"
              subtitle="Inspect each room's status across a date range: Available, Booked (with reservation reference), or Blocked."
            />

            <div className="role-workspace">
              <div className="app-container role-stack">
                <form className="role-filter-bar" onSubmit={handleApply}>
                  <DatePicker
                    label="Start date"
                    value={startDate}
                    rangeStart={startDate}
                    rangeEnd={endDate}
                    placeholder="Select start date"
                    onChange={(val) => {
                      setStartDate(val);
                      if (dateError) {
                        setDateError(undefined);
                      }
                    }}
                    fieldClassName="role-filter-field-sm"
                  />
                  <DatePicker
                    label="End date"
                    value={endDate}
                    min={startDate || undefined}
                    rangeStart={startDate}
                    rangeEnd={endDate}
                    placeholder="Select end date"
                    onChange={(val) => {
                      setEndDate(val);
                      if (dateError) {
                        setDateError(undefined);
                      }
                    }}
                    fieldClassName="role-filter-field-sm"
                  />
                  <Button type="submit" variant="primary" size="sm">
                    Check range
                  </Button>
                </form>
                <FieldError message={dateError} />

                <div
                  className="availability-legend"
                  role="group"
                  aria-label="Status legend"
                >
                  <span className="flex items-center gap-2">
                    <StatusBadge status="available" /> Open for booking
                  </span>
                  <span className="flex items-center gap-2">
                    <StatusBadge status="booked" /> Reserved by a guest
                  </span>
                  <span className="flex items-center gap-2">
                    <StatusBadge status="blocked" /> Blocked or outside bookable
                    window
                  </span>
                </div>

                {availabilityContent}
              </div>
            </div>
          </div>
        );
      }}
    </AuthenticatedShell>
  );
}
