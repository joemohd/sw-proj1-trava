"use client";

import Link from "next/link";
import {
  ArrowRightIcon,
  Badge,
  ButtonLink,
  CalendarIcon,
  DownloadIcon,
  FlightRoute,
  HotelIcon,
  MetaText,
  PlaneIcon,
  Tag,
  type BadgeTone,
} from "@/components/ui";
import {
  getFlightETicketUrl,
  normalizeBookingStatus,
  type FlightBookingItem,
  type HotelReservationSummary,
} from "@/lib/api";
import {
  formatCents,
  formatDuration,
  formatShortDateUtc,
  parseLocalTime,
} from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { DashboardCard } from "../../DashboardCard";

interface CustomerJourneysBandProps {
  loading: boolean;
  error?: boolean;
  onRetry?: () => void;
  upcomingFlights: FlightBookingItem[];
  upcomingHotels: HotelReservationSummary[];
}

function bookingStatusTone(status: string): BadgeTone {
  switch (status) {
    case "Confirmed":
      return "success";
    case "Pending Payment":
      return "warning";
    case "Cancelled":
    case "Expired":
      return "error";
    default:
      return "accent";
  }
}

function shouldShowFlightFirst(
  nextFlight: FlightBookingItem | null,
  nextStay: HotelReservationSummary | null,
): boolean {
  if (nextFlight && !nextStay) return true;
  if (!nextFlight || !nextStay) return false;

  const flightTime = Date.parse(
    nextFlight.segments[0]?.departure.timestamp ?? "",
  );
  const hotelTime = Date.parse(nextStay.checkIn);
  if (!Number.isNaN(flightTime) && !Number.isNaN(hotelTime)) {
    return flightTime <= hotelTime;
  }
  return true;
}

function FlightBookingSummary({
  booking,
  totalUpcoming,
}: {
  booking: FlightBookingItem;
  totalUpcoming: number;
}) {
  const outbound = booking.segments[0];
  if (!outbound) return null;

  const dep = parseLocalTime(outbound.departure.localTime);
  const arr = parseLocalTime(outbound.arrival.localTime);
  const dayOffset =
    dep.date && arr.date && arr.date > dep.date ? "+1" : undefined;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Tag>
          <PlaneIcon size={12} className="mr-1 inline-block" />
          Flight
        </Tag>
        <Badge tone={bookingStatusTone(booking.status)}>{booking.status}</Badge>
      </div>

      <MetaText tabular>
        {outbound.airlineName} · {outbound.flightNumber} ·{" "}
        {formatShortDateUtc(dep.date)}
      </MetaText>

      <Link
        href={ROUTES.flightBookingDetails(booking.id)}
        className="dash-booking-link"
        aria-label={`View flight ${outbound.flightNumber} from ${outbound.departure.iataCode} to ${outbound.arrival.iataCode}`}
      >
        <FlightRoute
          departure={{
            time: dep.time,
            label: `${outbound.departure.iataCode} · Local`,
          }}
          arrival={{
            time: arr.time,
            label: `${outbound.arrival.iataCode} · Local`,
            dayOffset,
          }}
          duration={formatDuration(
            outbound.departure.timestamp,
            outbound.arrival.timestamp,
          )}
          stopsLabel={booking.segments.length > 1 ? "Round trip" : "One way"}
        />
      </Link>

      <MetaText tabular>
        {booking.reference ? `Ref ${booking.reference} · ` : ""}
        {outbound.cabinName} · {formatCents(booking.total)}
        {totalUpcoming > 1 ? ` · +${totalUpcoming - 1} more` : ""}
      </MetaText>
    </>
  );
}

function HotelBookingSummary({
  reservation,
  totalUpcoming,
}: {
  reservation: HotelReservationSummary;
  totalUpcoming: number;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Tag>
          <HotelIcon size={12} className="mr-1 inline-block" />
          Hotel
        </Tag>
        <Badge tone={bookingStatusTone(reservation.status)}>
          {reservation.status}
        </Badge>
      </div>

      <h2 className="dash-card-title">
        <Link href={ROUTES.hotelBooking(reservation.id)} className="dash-card-title-link">
          {reservation.hotel?.name ?? "Hotel reservation"}
        </Link>
      </h2>

      <MetaText tabular>
        {formatShortDateUtc(reservation.checkIn)} –{" "}
        {formatShortDateUtc(reservation.checkOut)} · {reservation.nights}{" "}
        {reservation.nights === 1 ? "night" : "nights"}
      </MetaText>

      <MetaText tabular>
        Ref {reservation.reference} · {reservation.rooms.length}{" "}
        {reservation.rooms.length === 1 ? "room" : "rooms"} ·{" "}
        {formatCents(reservation.total)}
        {totalUpcoming > 1 ? ` · +${totalUpcoming - 1} more` : ""}
      </MetaText>
    </>
  );
}

export function CustomerJourneysBand({
  loading,
  error,
  onRetry,
  upcomingFlights,
  upcomingHotels,
}: CustomerJourneysBandProps) {
  const nextFlight = upcomingFlights[0] ?? null;
  const nextStay = upcomingHotels[0] ?? null;
  const totalUpcoming = upcomingFlights.length + upcomingHotels.length;
  const showFlight =
    shouldShowFlightFirst(nextFlight, nextStay) &&
    Boolean(nextFlight?.segments[0]);

  const nextFlightStatus = normalizeBookingStatus(nextFlight?.status);
  const footer =
    showFlight && nextFlight ? (
      <>
        {nextFlightStatus === "Pending Payment" ? (
          <ButtonLink
            href={ROUTES.paymentCheckout("flight", nextFlight.id)}
            variant="primary"
            size="sm"
          >
            Complete payment
          </ButtonLink>
        ) : nextFlightStatus === "Confirmed" ? (
          <a
            href={getFlightETicketUrl(nextFlight.id)}
            className="dash-card-link"
            download
          >
            <DownloadIcon size={14} />
            Download e-ticket
          </a>
        ) : (
          <Link href={ROUTES.flightBookingDetails(nextFlight.id)} className="dash-card-link">
            View booking
            <ArrowRightIcon size={14} />
          </Link>
        )}

        <Link href={ROUTES.flightBookingDetails(nextFlight.id)} className="dash-card-link-quiet">
          Manage booking
        </Link>
      </>
    ) : nextStay ? (
      <>
        <Link href={ROUTES.hotelBooking(nextStay.id)} className="dash-card-link">
          View reservation
          <ArrowRightIcon size={14} />
        </Link>
        <Link href={ROUTES.bookings} className="dash-card-link-quiet">
          All bookings
        </Link>
      </>
    ) : (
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
      {showFlight && nextFlight ? (
        <FlightBookingSummary
          booking={nextFlight}
          totalUpcoming={totalUpcoming}
        />
      ) : nextStay ? (
        <HotelBookingSummary
          reservation={nextStay}
          totalUpcoming={totalUpcoming}
        />
      ) : (
        <>
          <h2 className="dash-card-title">No upcoming bookings</h2>
          <p className="dash-card-copy">
            Your booked flights and hotel reservations will appear here once
            confirmed.
          </p>
        </>
      )}
    </DashboardCard>
  );
}
