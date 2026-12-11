"use client";

import "@/styles/role-workspace.css";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Button,
  DataTable,
  EmptyState,
  Pagination,
  SkeletonBlock,
  Tag,
  type DataTableColumn,
} from "@/components/ui";
import {
  ApiError,
  BOOKING_STATUS_OPTIONS,
  getMyHotel,
  listHotelReservations,
  type ModeratorHotelReservation,
  type MyHotelProfile,
} from "@/lib/api";
import { DESIGN_TOKENS } from "@/lib/design-tokens";
import {
  formatCents,
  formatPersonName,
  formatShortDateUtc,
} from "@/lib/format";
import {
  DropdownSelect,
  ErrorPanel,
  ProviderDeactivatedBanner,
  readUrlQueryParams,
  RolePageHeader,
  StatusBadge,
  syncUrlQueryParams,
} from "../shared";

export function HotelReservationsView() {
  const [hotel, setHotel] = useState<MyHotelProfile | null>(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [refFilter, setRefFilter] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reservations, setReservations] = useState<ModeratorHotelReservation[]>(
    [],
  );
  const [total, setTotal] = useState(0);

  useEffect(() => {
    const params = readUrlQueryParams();
    const initialPage = Math.max(1, Number(params.get("page") ?? 1) || 1);
    const initialStatus = params.get("status") ?? "";
    const initialRef = params.get("ref") ?? "";
    void Promise.resolve().then(() => {
      setPage(initialPage);
      setStatusFilter(initialStatus);
      setRefFilter(initialRef);
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    syncUrlQueryParams({ page, status: statusFilter, ref: refFilter });
  }, [hydrated, page, statusFilter, refFilter]);

  const loadReservations = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const myHotel = await getMyHotel({ signal });
        if (signal?.aborted) {
          return;
        }
        setHotel(myHotel);

        const trimmedRef = refFilter.trim();
        if (trimmedRef) {
          const first = await listHotelReservations(
            myHotel.id,
            {
              page: 1,
              limit: DESIGN_TOKENS.DEFAULT_PAGE_SIZE,
              status: statusFilter || undefined,
            },
            { signal },
          );
          if (signal?.aborted) {
            return;
          }
          const allItems = [...first.items];
          const totalPages = Math.min(first.totalPages, 50);
          if (totalPages > 1) {
            const pageNumbers = Array.from(
              { length: totalPages - 1 },
              (_, idx) => idx + 2,
            );
            const settled = await Promise.allSettled(
              pageNumbers.map((pageNum) =>
                listHotelReservations(
                  myHotel.id,
                  {
                    page: pageNum,
                    limit: DESIGN_TOKENS.DEFAULT_PAGE_SIZE,
                    status: statusFilter || undefined,
                  },
                  { signal },
                ),
              ),
            );
            if (signal?.aborted) {
              return;
            }
            for (const res of settled) {
              if (res.status === "fulfilled") {
                allItems.push(...res.value.items);
              }
            }
          }
          const needle = trimmedRef.replace(/^#/, "").toLowerCase();
          const matched = allItems.filter((item) =>
            item.id.toLowerCase().includes(needle),
          );
          const startIdx = (page - 1) * DESIGN_TOKENS.DEFAULT_PAGE_SIZE;
          setReservations(
            matched.slice(startIdx, startIdx + DESIGN_TOKENS.DEFAULT_PAGE_SIZE),
          );
          setTotal(matched.length);
          setError(null);
          return;
        }

        const res = await listHotelReservations(
          myHotel.id,
          {
            page,
            limit: DESIGN_TOKENS.DEFAULT_PAGE_SIZE,
            status: statusFilter || undefined,
          },
          { signal },
        );
        if (signal?.aborted) {
          return;
        }
        setReservations(res.items);
        setTotal(res.total);
        setError(null);
      } catch (err) {
        if (signal?.aborted) {
          return;
        }
        let message = "Could not load hotel reservations.";
        if (err instanceof ApiError) {
          message = err.message;
        }
        setError(message);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setUpdating(false);
        }
      }
    },
    [page, statusFilter, refFilter],
  );

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    const controller = new AbortController();
    void Promise.resolve().then(() => loadReservations(controller.signal));
    return () => controller.abort();
  }, [hydrated, loadReservations]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadReservations();
  };

  const resetFilters = () => {
    setUpdating(true);
    setStatusFilter("");
    setRefFilter("");
    setPage(1);
  };

  const columns: DataTableColumn<ModeratorHotelReservation>[] = [
    {
      key: "id",
      header: "Reference",
      isRowHeader: true,
      render: (r) => <span className="code-mono">#{r.id.slice(-8)}</span>,
    },
    {
      key: "guest",
      header: "Guest",
      render: (r) => {
        const name = formatPersonName(r.guest);
        const email = r.guest?.emailAddress || r.guest?.email;
        return (
          <div>
            <div className="text-sm text-text-primary">{name}</div>
            {email && <div className="text-xs text-text-muted">{email}</div>}
          </div>
        );
      },
    },
    {
      key: "rooms",
      header: "Rooms & Guests",
      tabular: true,
      render: (r) => {
        const totalGuests = r.rooms.reduce((s, rm) => s + rm.guests, 0);
        let roomSuffix = "s";
        if (r.rooms.length === 1) {
          roomSuffix = "";
        }
        let guestSuffix = "s";
        if (totalGuests === 1) {
          guestSuffix = "";
        }
        return `${r.rooms.length} room${roomSuffix} · ${totalGuests} guest${guestSuffix}`;
      },
    },
    {
      key: "dates",
      header: "Stay Dates",
      tabular: true,
      render: (r) =>
        `${formatShortDateUtc(r.checkIn)} → ${formatShortDateUtc(r.checkOut)} (${r.nights}n)`,
    },
    {
      key: "total",
      header: "Total",
      align: "numeric",
      render: (r) => formatCents(r.total),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <StatusBadge status={r.status} />,
    },
  ];

  return (
    <AuthenticatedShell
      allowedRoles={["hotel moderator"]}
      mainLabel="Hotel reservations"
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

        let bodyContent: ReactNode;
        if (loading) {
          bodyContent = <SkeletonBlock className="role-skeleton-md" />;
        } else if (error) {
          bodyContent = <ErrorPanel message={error} onRetry={handleRetry} />;
        } else {
          bodyContent = (
            <>
              <DataTable
                columns={columns}
                rows={reservations}
                getRowKey={(r) => r.id}
                ariaLabel="Hotel reservations table"
                stackOnMobile
                emptyState={
                  <EmptyState
                    title="No reservations found"
                    description="Guest reservations matching these filters will appear here."
                    action={(statusFilter || refFilter) && (
                      <Button variant="secondary" size="sm" onClick={resetFilters}>Reset filters</Button>
                    )}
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
                ariaLabel="Reservations pagination"
              />
            </>
          );
        }

        return (
          <div className="role-shell">
            <RolePageHeader
              kicker="Hotel Operations · Reservations"
              title="Guest Reservations"
              subtitle="Inspect all guest reservations for your assigned hotel, filtered by booking status."
              banner={deactivatedBanner}
            />

            <div className="role-workspace">
              <div className="app-container role-stack">
                <div className="role-filter-bar">
                  <DropdownSelect
                    label="Reservation status"
                    options={BOOKING_STATUS_OPTIONS}
                    value={statusFilter}
                    onChange={(val) => {
                      setUpdating(true);
                      setStatusFilter(val);
                      setPage(1);
                    }}
                    fieldClassName="role-filter-field-sm"
                  />
                  {refFilter && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Tag>
                        Ref:{" "}
                        <span className="code-mono">
                          #{refFilter.slice(-8)}
                        </span>
                      </Tag>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setUpdating(true);
                          setRefFilter("");
                          setPage(1);
                        }}
                      >
                        Clear reference
                      </Button>
                    </div>
                  )}
                </div>

                {updating && <p role="status" className="role-updating-indicator">Updating…</p>}
                <div aria-busy={updating} className={cn(updating && "role-table-updating")}>
                  {bodyContent}
                </div>
              </div>
            </div>
          </div>
        );
      }}
    </AuthenticatedShell>
  );
}
