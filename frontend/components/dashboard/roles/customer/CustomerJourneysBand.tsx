"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRightIcon,
  Badge,
  ButtonLink,
  CalendarIcon,
  HotelIcon,
  MetaText,
  PlaneIcon,
  type BadgeTone,
} from "@/components/ui";
import {
  normalizeBookingStatus,
  normalizeHotelStatus,
  type FlightBookingItem,
  type HotelReservationSummary,
} from "@/lib/api";
import {
  bookingStatusTone,
  formatShortDateUtc,
  parseLocalTime,
} from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { DashboardCard } from "../../DashboardCard";

const MAX_VISIBLE_BOOKINGS = 3;

interface CustomerJourneysBandProps {
  loading: boolean;
  error?: boolean;
  onRetry?: () => void;
  upcomingFlights: FlightBookingItem[];
  upcomingHotels: HotelReservationSummary[];
}

interface UpcomingBookingRow {
  key: string;
  kind: "flight" | "hotel";
  href: string;
  title: string;
  meta: string;
  statusLabel: string;
  statusTone: BadgeTone;
  sortMs: number;
  pendingPaymentHref: string | null;
}

function parseSortMs(iso: string | undefined): number {
  if (!iso) {
    return Number.MAX_SAFE_INTEGER;
  }
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) {
    return Number.MAX_SAFE_INTEGER;
  }
  return parsed;
}

function buildBookingRows(
  upcomingFlights: FlightBookingItem[],
  upcomingHotels: HotelReservationSummary[],
): UpcomingBookingRow[] {
  const rows: UpcomingBookingRow[] = [];

  for (const flight of upcomingFlights) {
    const outbound = flight.segments[0];
    if (!outbound) {
      continue;
    }

    const dep = parseLocalTime(outbound.departure.localTime);
    let routeArrow = "→";
    if (flight.segments.length > 1) {
      routeArrow = "⇄";
    }

    const statusLabel = normalizeBookingStatus(flight.status) ?? flight.status;
    let pendingPaymentHref: string | null = null;
    if (statusLabel === "Pending Payment") {
      pendingPaymentHref = ROUTES.paymentCheckout("flight", flight.id);
    }

    rows.push({
      key: `flight:${flight.id}`,
      kind: "flight",
      href: ROUTES.flightBookingDetails(flight.id),
      title: `${outbound.departure.iataCode} ${routeArrow} ${outbound.arrival.iataCode}`,
      meta: `${formatShortDateUtc(dep.date)} · ${outbound.flightNumber} · ${outbound.airlineName}`,
      statusLabel,
      statusTone: bookingStatusTone(flight.status),
      sortMs: parseSortMs(outbound.departure.timestamp),
      pendingPaymentHref,
    });
  }

  for (const hotel of upcomingHotels) {
    const statusLabel = normalizeHotelStatus(hotel.status) ?? hotel.status;
    let nightLabel = "nights";
    if (hotel.nights === 1) {
      nightLabel = "night";
    }

    let pendingPaymentHref: string | null = null;
    if (statusLabel === "Pending Payment") {
      pendingPaymentHref = ROUTES.paymentCheckout("hotel", hotel.id);
    }

    rows.push({
      key: `hotel:${hotel.id}`,
      kind: "hotel",
      href: ROUTES.hotelBooking(hotel.id),
      title: hotel.hotel?.name ?? "Hotel reservation",
      meta: `${formatShortDateUtc(hotel.checkIn)} – ${formatShortDateUtc(hotel.checkOut)} · ${hotel.nights} ${nightLabel}`,
      statusLabel,
      statusTone: bookingStatusTone(hotel.status),
      sortMs: parseSortMs(hotel.checkIn),
      pendingPaymentHref,
    });
  }

  rows.sort((a, b) => a.sortMs - b.sortMs);
  return rows;
}

export function CustomerJourneysBand({
  loading,
  error,
  onRetry,
  upcomingFlights,
  upcomingHotels,
}: CustomerJourneysBandProps) {
  const rows = buildBookingRows(upcomingFlights, upcomingHotels);
  const visibleRows = rows.slice(0, MAX_VISIBLE_BOOKINGS);
  const remainingCount = Math.max(0, rows.length - visibleRows.length);

  let footer: ReactNode;
  let content: ReactNode;

  if (visibleRows.length > 0) {
    let summaryText = `${rows.length} upcoming`;
    if (remainingCount === 0) {
      summaryText = `Showing all ${rows.length} upcoming`;
    }

    footer = (
      <>
        <MetaText tabular>{summaryText}</MetaText>
        {remainingCount > 0 && (
          <Link href={ROUTES.bookings} className="dash-card-link">
            +{remainingCount} more bookings
            <ArrowRightIcon size={14} />
          </Link>
        )}
      </>
    );

    content = (
      <ul className="dash-booking-list">
        {visibleRows.map((row) => {
          let kindIcon: ReactNode;
          if (row.kind === "flight") {
            kindIcon = <PlaneIcon size={14} aria-hidden="true" />;
          } else {
            kindIcon = <HotelIcon size={14} aria-hidden="true" />;
          }

          return (
            <li key={row.key} className="dash-booking-row">
              <span className="dash-booking-icon" aria-hidden="true">
                {kindIcon}
              </span>

              <div className="dash-booking-main">
                <Link href={row.href} className="dash-booking-row-link">
                  {row.title}
                </Link>
                <MetaText tabular>{row.meta}</MetaText>
              </div>

              <div className="dash-booking-aside">
                <Badge tone={row.statusTone}>{row.statusLabel}</Badge>
                {row.pendingPaymentHref && (
                  <Link
                    href={row.pendingPaymentHref}
                    className="dash-booking-pay-link"
                  >
                    Pay now
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    );
  } else {
    footer = (
      <>
        <ButtonLink href={ROUTES.flights} variant="secondary" size="sm">
          <PlaneIcon size={14} />
          Search flights
        </ButtonLink>
        <Link href={ROUTES.hotels} className="dash-card-link-quiet">
          Browse hotels
        </Link>
      </>
    );

    content = (
      <>
        <h2 className="dash-card-title">No upcoming bookings</h2>
        <p className="dash-card-copy">
          Your upcoming flights and hotel reservations will appear here once you
          book.
        </p>
      </>
    );
  }

  return (
    <DashboardCard
      kicker="Bookings"
      icon={<CalendarIcon size={15} />}
      headerLink={{ href: ROUTES.bookings, label: "My bookings" }}
      loading={loading}
      error={error}
      onRetry={onRetry}
      footer={footer}
    >
      {content}
    </DashboardCard>
  );
}
