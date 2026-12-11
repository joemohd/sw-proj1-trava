"use client";

import "@/styles/role-workspace.css";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  DataTable,
  EmptyState,
  Pagination,
  SkeletonBlock,
  type DataTableColumn,
} from "@/components/ui";
import {
  ApiError,
  BOOKING_STATUS_OPTIONS,
  getMyHotel,
  listHotelReservations,
  type ModeratorHotelReservation,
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
  readUrlQueryParams,
  RolePageHeader,
  StatusBadge,
  syncUrlQueryParams,
} from "../shared";

export function HotelReservationsView() {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reservations, setReservations] = useState<ModeratorHotelReservation[]>(
    [],
  );
  const [total, setTotal] = useState(0);

  useEffect(() => {
    const params = readUrlQueryParams();
    const initialPage = Math.max(1, Number(params.get("page") ?? 1) || 1);
    const initialStatus = params.get("status") ?? "";
    void Promise.resolve().then(() => {
      setPage(initialPage);
      setStatusFilter(initialStatus);
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    syncUrlQueryParams({ page, status: statusFilter });
  }, [hydrated, page, statusFilter]);

  const loadReservations = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const myHotel = await getMyHotel({ signal });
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
        }
      }
    },
    [page, statusFilter],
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
                emptyState={
                  <EmptyState
                    title="No reservations found"
                    description="Guest reservations matching this status will appear here."
                  />
                }
              />
              <Pagination
                page={page}
                totalItems={total}
                onPageChange={setPage}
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
            />

            <div className="role-workspace">
              <div className="app-container role-stack">
                <div className="role-filter-bar">
                  <DropdownSelect
                    label="Reservation status"
                    options={BOOKING_STATUS_OPTIONS}
                    value={statusFilter}
                    onChange={(val) => {
                      setLoading(true);
                      setStatusFilter(val);
                      setPage(1);
                    }}
                    fieldClassName="role-filter-field-sm"
                  />
                </div>

                {bodyContent}
              </div>
            </div>
          </div>
        );
      }}
    </AuthenticatedShell>
  );
}
