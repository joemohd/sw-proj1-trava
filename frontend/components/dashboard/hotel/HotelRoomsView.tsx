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
  useToast,
  type DataTableColumn,
} from "@/components/ui";
import {
  ApiError,
  deleteHotelRoom,
  getMyHotel,
  listHotelRooms,
  type HotelRoomItem,
  type MyHotelProfile,
} from "@/lib/api";
import { formatCents } from "@/lib/format";
import {
  ConfirmActionDialog,
  ErrorPanel,
  ProviderDeactivatedBanner,
  readUrlQueryParams,
  RolePageHeader,
  StatusBadge,
  syncUrlQueryParams,
} from "../shared";
import { AddRoomDialog, EditRoomDialog } from "./RoomFormDialogs";
import { RoomScheduleDrawer } from "./RoomScheduleDrawer";

export function HotelRoomsView() {
  const { toast } = useToast();
  const [hotel, setHotel] = useState<MyHotelProfile | null>(null);
  const [page, setPage] = useState(1);
  const [hydrated, setHydrated] = useState(false);

  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rooms, setRooms] = useState<HotelRoomItem[]>([]);
  const [total, setTotal] = useState(0);

  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<HotelRoomItem | null>(null);
  const [availTarget, setAvailTarget] = useState<HotelRoomItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HotelRoomItem | null>(null);

  useEffect(() => {
    const params = readUrlQueryParams();
    const initialPage = Math.max(1, Number(params.get("page") ?? 1) || 1);
    void Promise.resolve().then(() => {
      setPage(initialPage);
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    syncUrlQueryParams({ page });
  }, [hydrated, page]);

  const loadRooms = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const myHotel = await getMyHotel({ signal });
        const roomsRes = await listHotelRooms(myHotel.id, page, { signal });
        if (signal?.aborted) {
          return;
        }
        setHotel(myHotel);
        setRooms(roomsRes.items);
        setTotal(roomsRes.total);
        setError(null);
        setAvailTarget((prev) => {
          if (!prev) {
            return null;
          }
          return roomsRes.items.find((r) => r.id === prev.id) ?? prev;
        });
      } catch (err) {
        if (signal?.aborted) {
          return;
        }
        let message = "Could not load hotel rooms.";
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
    [page],
  );

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    const controller = new AbortController();
    void Promise.resolve().then(() => loadRooms(controller.signal));
    return () => controller.abort();
  }, [hydrated, loadRooms]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadRooms();
  };

  const handleConfirmDeleteRoom = async () => {
    if (!hotel || !deleteTarget) {
      return;
    }
    await deleteHotelRoom(hotel.id, deleteTarget.id);
    toast(`Room ${deleteTarget.number} deleted`);
    void loadRooms();
  };

  const columns: DataTableColumn<HotelRoomItem>[] = [
    {
      key: "number",
      header: "Room",
      isRowHeader: true,
      render: (r) => <span className="code-mono">#{r.number}</span>,
    },
    {
      key: "type",
      header: "Type",
      render: (r) => r.type ?? "Standard",
    },
    {
      key: "capacity",
      header: "Beds / Max Guests",
      tabular: true,
      render: (r) => {
        let bedSuffix = "";
        if (r.bedCount > 1) {
          bedSuffix = "s";
        }
        return `${r.bedCount} bed${bedSuffix} · ${r.maxOccupancy} max`;
      },
    },
    {
      key: "price",
      header: "Nightly Rate",
      align: "numeric",
      render: (r) => formatCents(r.pricePerNight),
    },
    {
      key: "windows",
      header: "Bookable / Blocked",
      tabular: true,
      render: (r) => {
        let windowSuffix = "s";
        if (r.availability.length === 1) {
          windowSuffix = "";
        }
        return `${r.availability.length} window${windowSuffix} · ${r.blockedDates.length} blocked`;
      },
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      align: "actions",
      render: (r) => (
        <div className="role-actions-row">
          <Button
            variant="secondary"
            size="sm"
            aria-label={`Manage dates for room ${r.number}`}
            onClick={() => setAvailTarget(r)}
          >
            Dates
          </Button>
          <Button
            variant="secondary"
            size="sm"
            aria-label={`Edit room ${r.number}`}
            onClick={() => setEditTarget(r)}
          >
            Edit
          </Button>
          <Button
            variant="destructive"
            size="sm"
            aria-label={`Delete room ${r.number}`}
            onClick={() => setDeleteTarget(r)}
          >
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <AuthenticatedShell
      allowedRoles={["hotel moderator"]}
      mainLabel="Hotel room inventory"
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
                rows={rooms}
                getRowKey={(r) => r.id}
                ariaLabel="Hotel room inventory table"
                stackOnMobile
                emptyState={
                  <EmptyState
                    title="No rooms configured yet"
                    description="Add your first room and define bookable date ranges so guests can reserve stays."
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
                ariaLabel="Rooms pagination"
              />
            </>
          );
        }

        let deactivatedBanner: ReactNode = null;
        if (hotel?.status === "deactivated") {
          deactivatedBanner = (
            <ProviderDeactivatedBanner
              provider="hotel"
              providerName={hotel.name}
            />
          );
        }

        return (
          <div className="role-shell">
            <RolePageHeader
              kicker="Hotel Operations · Rooms"
              title="Rooms & Bookable Windows"
              subtitle="Manage room inventory, nightly rates, bookable availability windows, and blocked dates."
              actions={
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!hotel}
                  onClick={() => setAddOpen(true)}
                >
                  Add room
                </Button>
              }
              banner={deactivatedBanner}
            />

            <div className="role-workspace">
              <div className="app-container role-stack">
                {updating && <p role="status" className="role-updating-indicator">Updating…</p>}
                <div aria-busy={updating} className={cn(updating && "role-table-updating")}>
                  {bodyContent}
                </div></div>
            </div>

            {hotel && (
              <>
                <AddRoomDialog
                  open={addOpen}
                  onOpenChange={setAddOpen}
                  hotelId={hotel.id}
                  onCreated={() => {
                    setPage(1);
                    void loadRooms();
                  }}
                />
                <EditRoomDialog
                  room={editTarget}
                  hotelId={hotel.id}
                  onClose={() => setEditTarget(null)}
                  onSaved={() => void loadRooms()}
                />
                <RoomScheduleDrawer
                  key={availTarget?.id ?? "closed"}
                  room={availTarget}
                  hotelId={hotel.id}
                  onClose={() => setAvailTarget(null)}
                  onUpdated={(updated) => {
                    setAvailTarget(updated);
                    void loadRooms();
                  }}
                />
              </>
            )}

            <ConfirmActionDialog
              open={Boolean(deleteTarget)}
              onOpenChange={(open) => {
                if (!open) {
                  setDeleteTarget(null);
                }
              }}
              label="Delete Room"
              title={`Delete Room #${deleteTarget?.number ?? ""}?`}
              description="Deletion is only permitted for rooms that have never been reserved. If this room has past or active reservations, deactivate it from the Edit dialog instead."
              confirmLabel="Delete room"
              destructive
              onConfirm={handleConfirmDeleteRoom}
            />
          </div>
        );
      }}
    </AuthenticatedShell>
  );
}
