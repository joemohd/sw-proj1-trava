"use client";

import "@/styles/role-workspace.css";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import {
  BookOpenIcon,
  ButtonLink,
  CalendarIcon,
  HotelIcon,
  KpiDeck,
  SkeletonBlock,
  WalletIcon,
} from "@/components/ui";
import {
  ApiError,
  getMyHotel,
  listHotelReservations,
  listHotelReviews,
  listHotelRooms,
  type ModeratorHotelReservation,
  type MyHotelProfile,
} from "@/lib/api";
import { DESIGN_TOKENS } from "@/lib/design-tokens";
import {
  formatCents,
  formatPersonName,
  formatShortDateUtc,
} from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { DashboardCard } from "../DashboardCard";
import {
  ErrorPanel,
  ProviderDeactivatedBanner,
  RolePageHeader,
  StatusBadge,
} from "../shared";
import type { RoleDashboardProps } from "./types";

export function HotelModeratorDashboard({ user }: RoleDashboardProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hotel, setHotel] = useState<MyHotelProfile | null>(null);
  const [roomsTotal, setRoomsTotal] = useState(0);
  const [activeRoomsCount, setActiveRoomsCount] = useState(0);
  const [reservations, setReservations] = useState<ModeratorHotelReservation[]>(
    [],
  );
  const [reservationsTotal, setReservationsTotal] = useState(0);
  const [reviewsCount, setReviewsCount] = useState(0);

  const loadOverview = useCallback(async (signal?: AbortSignal) => {
    try {
      const myHotel = await getMyHotel({ signal });
      const [roomsRes, reservationsRes, reviewsRes] = await Promise.allSettled([
        listHotelRooms(myHotel.id, 1, { signal }),
        listHotelReservations(
          myHotel.id,
          { page: 1, limit: DESIGN_TOKENS.DEFAULT_PAGE_SIZE },
          { signal },
        ),
        listHotelReviews(
          myHotel.id,
          { page: 1, limit: DESIGN_TOKENS.DEFAULT_PAGE_SIZE },
          { signal },
        ),
      ]);
      if (signal?.aborted) {
        return;
      }

      setHotel(myHotel);
      setError(null);
      if (roomsRes.status === "fulfilled") {
        const allRooms = [...roomsRes.value.items];
        const totalRoomPages = Math.min(roomsRes.value.totalPages, 50);
        if (totalRoomPages > 1) {
          const pageNumbers = Array.from(
            { length: totalRoomPages - 1 },
            (_, idx) => idx + 2,
          );
          const extraPages = await Promise.allSettled(
            pageNumbers.map((pageNum) =>
              listHotelRooms(myHotel.id, pageNum, { signal }),
            ),
          );
          if (signal?.aborted) {
            return;
          }
          for (const extra of extraPages) {
            if (extra.status === "fulfilled") {
              allRooms.push(...extra.value.items);
            }
          }
        }
        setRoomsTotal(roomsRes.value.total);
        setActiveRoomsCount(
          allRooms.filter((r) => r.status === "active").length,
        );
      }
      if (reservationsRes.status === "fulfilled") {
        setReservations(reservationsRes.value.items);
        setReservationsTotal(reservationsRes.value.total);
      }
      if (reviewsRes.status === "fulfilled") {
        setReviewsCount(reviewsRes.value.ratingsCount ?? reviewsRes.value.total);
      }
    } catch (err) {
      if (signal?.aborted) {
        return;
      }
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Could not load your hotel overview.");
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

  const locationLabel = [hotel?.city, hotel?.country].filter(Boolean).join(", ");

  let headerTitle = "Hotel Desk";
  let headerSubtitle = `Signed in as ${user.fullName}`;
  let statusBadge: ReactNode = null;
  let deactivatedBanner: ReactNode = null;
  if (hotel) {
    headerTitle = hotel.name;
    headerSubtitle = `${locationLabel || hotel.address} · ${hotel.starClass}-star property · Managed by ${user.fullName}`;
    statusBadge = <StatusBadge status={hotel.status} />;
    if (hotel.status === "deactivated") {
      deactivatedBanner = (
        <ProviderDeactivatedBanner provider="hotel" providerName={hotel.name} />
      );
    }
  }

  let workspaceContent: ReactNode;
  if (loading) {
    workspaceContent = <SkeletonBlock className="role-skeleton-sm" />;
  } else if (error || !hotel) {
    workspaceContent = (
      <ErrorPanel
        message={error ?? "No hotel assigned to your account."}
        onRetry={handleRetry}
      />
    );
  } else {
    let reviewSuffix = "s";
    if (reviewsCount === 1) {
      reviewSuffix = "";
    }

    let checkInOutValue = "Not set";
    if (hotel.checkInTime && hotel.checkOutTime) {
      checkInOutValue = `${hotel.checkInTime} · ${hotel.checkOutTime}`;
    }

    let tierSuffix = "s";
    if (hotel.cancellationTiers.length === 1) {
      tierSuffix = "";
    }

    let reservationsContent: ReactNode;
    if (reservations.length === 0) {
      reservationsContent = (
        <p className="dash-card-copy">
          No reservations yet. Open bookable date ranges on your rooms so
          guests can book stays.
        </p>
      );
    } else {
      reservationsContent = (
        <ul className="role-mini-list">
          {reservations.slice(0, 5).map((r) => {
            const guestName = formatPersonName(r.guest, "Guest");
            return (
              <li key={r.id} className="role-mini-item">
                <div className="min-w-0 flex-1">
                  <div className="role-mini-primary truncate">
                    {guestName} · #{r.id.slice(-6)}
                  </div>
                  <div className="role-mini-meta">
                    {formatShortDateUtc(r.checkIn)} →{" "}
                    {formatShortDateUtc(r.checkOut)} ({r.nights}n) ·{" "}
                    {formatCents(r.total)}
                  </div>
                </div>
                <StatusBadge status={r.status} />
              </li>
            );
          })}
        </ul>
      );
    }

    workspaceContent = (
      <>
        <KpiDeck
          ariaLabel="Hotel operational metrics"
          items={[
            {
              label: "Rooms",
              value: `${activeRoomsCount} / ${roomsTotal}`,
              delta: "Active / total rooms",
            },
            {
              label: "Reservations",
              value: reservationsTotal.toLocaleString(),
              delta: "Total guest bookings",
            },
            {
              label: "Guest Rating",
              value: `${hotel.averageRating.toFixed(1)} / 5`,
              delta: `${reviewsCount} review${reviewSuffix}`,
            },
            {
              label: "Check-in / Check-out",
              value: checkInOutValue,
              delta: `${hotel.cancellationTiers.length} refund tier${tierSuffix}`,
            },
          ]}
        />

        <div className="role-grid-2">
          <DashboardCard
            kicker="Upcoming Reservations"
            icon={<CalendarIcon size={15} />}
            headerLink={{
              href: ROUTES.hotelReservations,
              label: "All reservations",
            }}
          >
            {reservationsContent}
          </DashboardCard>

          <div className="role-grid-2">
            <DashboardCard
              kicker="Rooms & Windows"
              icon={<HotelIcon size={15} />}
              headerLink={{ href: ROUTES.hotelRooms, label: "Manage" }}
            >
              <p className="dash-card-copy">
                Add rooms, update nightly rates, configure bookable windows, or
                block dates for maintenance.
              </p>
            </DashboardCard>

            <DashboardCard
              kicker="Availability Grid"
              icon={<CalendarIcon size={15} />}
              headerLink={{
                href: ROUTES.hotelAvailability,
                label: "Inspect",
              }}
            >
              <p className="dash-card-copy">
                Inspect room-by-date status across any date range: Available,
                Booked, or Blocked.
              </p>
            </DashboardCard>

            <DashboardCard
              kicker="Guest Reviews"
              icon={<BookOpenIcon size={15} />}
              headerLink={{ href: ROUTES.hotelReviews, label: "Respond" }}
            >
              <p className="dash-card-copy">
                Read verified guest feedback and post official hotel moderator
                replies.
              </p>
            </DashboardCard>

            <DashboardCard
              kicker="Policies"
              icon={<WalletIcon size={15} />}
              headerLink={{ href: ROUTES.hotelPolicies, label: "Edit" }}
            >
              <p className="dash-card-copy">
                Set standard check-in/check-out times and cancellation refund
                tiers.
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
      aria-label={`Hotel moderator dashboard for ${user.username}`}
    >
      <RolePageHeader
        kicker="Hotel Operations"
        title={headerTitle}
        subtitle={headerSubtitle}
        statusBadge={statusBadge}
        actions={
          <>
            <ButtonLink href={ROUTES.hotelAvailability} variant="secondary" size="sm">
              Availability
            </ButtonLink>
            <ButtonLink href={ROUTES.hotelProfile} variant="secondary" size="sm">
              Edit profile
            </ButtonLink>
            <ButtonLink href={ROUTES.hotelRooms} variant="primary" size="sm">
              Manage rooms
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
