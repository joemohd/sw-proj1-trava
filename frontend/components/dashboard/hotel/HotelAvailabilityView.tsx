"use client";

import "@/styles/role-workspace.css";
import Link from "next/link";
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
  SkeletonBlock,
  Tag,
  type DataTableColumn,
} from "@/components/ui";
import {
  ApiError,
  getHotelAvailability,
  getMyHotel,
  type HotelAvailabilityResponse,
  type MyHotelProfile,
  type RoomAvailabilityStatusItem,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { DESIGN_TOKENS } from "@/lib/design-tokens";
import { formatCents } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import {
  ErrorPanel,
  ProviderDeactivatedBanner,
  RolePageHeader,
  StatusBadge,
} from "../shared";

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function HotelAvailabilityView() {
  const [hotel, setHotel] = useState<MyHotelProfile | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [appliedStart, setAppliedStart] = useState("");
  const [appliedEnd, setAppliedEnd] = useState("");
  const [dateError, setDateError] = useState<string | undefined>(undefined);
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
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
        setHotel(myHotel);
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
          setUpdating(false);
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
    setPage(1);
    if (startDate !== appliedStart || endDate !== appliedEnd) {
      setUpdating(true);
      setAppliedStart(startDate);
      setAppliedEnd(endDate);
    }
  };

  const columns: DataTableColumn<RoomAvailabilityStatusItem>[] = [
    {
      key: "number",
      header: "Room",
      isRowHeader: true,
      render: (r) => (
        <div className="flex items-center gap-2">
          <Link
            href={ROUTES.hotelRooms}
            className="dash-card-title-link code-mono"
          >
            #{r.number}
          </Link>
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
          return (
            <Link
              href={`${ROUTES.hotelReservations}?ref=${encodeURIComponent(r.reservationReference)}`}
              className="dash-card-link code-mono"
            >
              {r.reservationReference}
            </Link>
          );
        }
        return <span className="text-xs text-text-muted">—</span>;
      },
    },
  ];

  const pageSize = DESIGN_TOKENS.DEFAULT_PAGE_SIZE;

  let checkButtonStatus: "pending" | "idle" = "idle";
  if (updating) {
    checkButtonStatus = "pending";
  }

  return (
    <AuthenticatedShell
      allowedRoles={["hotel moderator"]}
      mainLabel="Hotel availability overview"
    >
      {() => {
        let deactivatedBanner: ReactNode = null;
        if (hotel?.status === "deactivated") {
          deactivatedBanner = (
            <ProviderDeactivatedBanner
              provider="hotel"
              providerName={hotel.name}
            />
          );
        }

        let availabilityContent: ReactNode;
        if (loading) {
          availabilityContent = <SkeletonBlock className="role-skeleton-md" />;
        } else if (error) {
          availabilityContent = (
            <ErrorPanel message={error} onRetry={handleRetry} />
          );
        } else {
          const allRooms = availability?.rooms ?? [];
          const safePage = Math.min(
            page,
            Math.max(1, Math.ceil(allRooms.length / pageSize)),
          );
          const pagedRooms = allRooms.slice(
            (safePage - 1) * pageSize,
            safePage * pageSize,
          );

          availabilityContent = (
            <div
              aria-busy={updating}
              className={cn(updating && "role-table-updating")}
            >
              <DataTable
                columns={columns}
                rows={pagedRooms}
                getRowKey={(r) => r.id}
                ariaLabel="Hotel room availability table"
                stackOnMobile
                emptyState={
                  <EmptyState
                    title="No rooms found"
                    description="Add rooms to your hotel to inspect their availability."
                  />
                }
              />
              {allRooms.length > pageSize && (
                <div className="mt-4">
                  <Pagination
                    page={safePage}
                    totalItems={allRooms.length}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    ariaLabel="Room availability pagination"
                  />
                </div>
              )}
            </div>
          );
        }

        return (
          <div className="role-shell">
            <RolePageHeader
              kicker="Hotel Operations · Availability"
              title="Availability Overview"
              subtitle="Inspect each room's status across a date range: Available, Booked (with reservation reference), or Blocked."
              banner={deactivatedBanner}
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
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    status={checkButtonStatus}
                    pendingLabel="Updating…"
                  >
                    Check range
                  </Button>
                  {updating && (
                    <span
                      className="text-xs text-text-muted"
                      aria-live="polite"
                    >
                      Updating…
                    </span>
                  )}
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
