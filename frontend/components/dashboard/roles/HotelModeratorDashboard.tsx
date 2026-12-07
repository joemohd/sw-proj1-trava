"use client";

import "@/styles/customer-dashboard.css";
import "@/styles/role-workspace.css";
import { useCallback, useEffect, useState } from "react";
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
import { ErrorPanel, RolePageHeader, StatusBadge } from "../shared";
import type { RoleDashboardProps } from "./types";

/**
 * Hotel Moderator Overview Dashboard (HTL-01, HTL-03, HTL-08, HTL-22, HTL-24).
 */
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
      if (signal?.aborted) return;

      setHotel(myHotel);
      setError(null);
      if (roomsRes.status === "fulfilled") {
        setRoomsTotal(roomsRes.value.total);
        setActiveRoomsCount(
          roomsRes.value.items.filter((r) => r.status === "active").length,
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
      if (signal?.aborted) return;
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not load your hotel overview.",
      );
    } finally {
      if (!signal?.aborted) setLoading(false);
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

  return (
    <div
      className="role-shell"
      aria-label={`Hotel moderator dashboard for ${user.username}`}
    >
      <RolePageHeader
        kicker="Hotel Operations"
        title={hotel ? hotel.name : "Hotel Desk"}
        subtitle={
          hotel
            ? `${locationLabel || hotel.address} · ${hotel.starClass}-star property · Managed by ${user.fullName}`
            : `Signed in as ${user.fullName}`
        }
        statusBadge={hotel ? <StatusBadge status={hotel.status} /> : null}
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
        banner={
          hotel?.status === "deactivated" ? (
            <div className="role-banner" data-tone="warning" role="alert">
              <span>
                <strong>This hotel is currently deactivated by an administrator.</strong>{" "}
                Listings are hidden from public search and new reservations are
                blocked. Existing Confirmed reservations remain valid.
              </span>
            </div>
          ) : null
        }
      />

      <div className="role-workspace">
        <div className="app-container role-stack">
          {loading ? (
            <SkeletonBlock className="role-skeleton-sm" />
          ) : error || !hotel ? (
            <ErrorPanel
              message={error ?? "No hotel assigned to your account."}
              onRetry={handleRetry}
            />
          ) : (
            <>
              <KpiDeck
                ariaLabel="Hotel operational metrics"
                items={[
                  {
                    label: "Rooms",
                    value: `${activeRoomsCount} / ${roomsTotal}`,
                    delta: "Active on current page / total",
                  },
                  {
                    label: "Reservations",
                    value: reservationsTotal.toLocaleString(),
                    delta: "Total guest bookings",
                  },
                  {
                    label: "Guest Rating",
                    value: `${hotel.averageRating.toFixed(1)} / 5`,
                    delta: `${reviewsCount} review${reviewsCount === 1 ? "" : "s"}`,
                  },
                  {
                    label: "Check-in / Check-out",
                    value:
                      hotel.checkInTime && hotel.checkOutTime
                        ? `${hotel.checkInTime} · ${hotel.checkOutTime}`
                        : "Not set",
                    delta: `${hotel.cancellationTiers.length} refund tier${hotel.cancellationTiers.length === 1 ? "" : "s"}`,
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
                  {reservations.length === 0 ? (
                    <p className="dash-card-copy">
                      No reservations yet. Open bookable date ranges on your
                      rooms so guests can book stays.
                    </p>
                  ) : (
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
                  )}
                </DashboardCard>

                <div className="role-grid-2">
                  <DashboardCard
                    kicker="Rooms & Windows"
                    icon={<HotelIcon size={15} />}
                    headerLink={{ href: ROUTES.hotelRooms, label: "Manage" }}
                  >
                    <p className="dash-card-copy">
                      Add rooms, update nightly rates, configure bookable
                      windows, or block dates for maintenance.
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
                      Inspect room-by-date status across any date range:
                      Available, Booked, or Blocked.
                    </p>
                  </DashboardCard>

                  <DashboardCard
                    kicker="Guest Reviews"
                    icon={<BookOpenIcon size={15} />}
                    headerLink={{ href: ROUTES.hotelReviews, label: "Respond" }}
                  >
                    <p className="dash-card-copy">
                      Read verified guest feedback and post official hotel
                      moderator replies.
                    </p>
                  </DashboardCard>

                  <DashboardCard
                    kicker="Policies"
                    icon={<WalletIcon size={15} />}
                    headerLink={{ href: ROUTES.hotelPolicies, label: "Edit" }}
                  >
                    <p className="dash-card-copy">
                      Set standard check-in/check-out times and cancellation
                      refund tiers.
                    </p>
                  </DashboardCard>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
