"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { FlightTicket, hasIssuedFlightTicket } from "@/components/flight-bookings/FlightTicket";
import { HotelStayCard } from "@/components/bookings/hotels/HotelStayCard";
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
} from "@/components/ui";
import {
  getFlightETicketUrl,
  normalizeBookingStatus,
  normalizeHotelStatus,
  type FlightBookingItem,
  type HotelReservationSummary,
} from "@/lib/api";
import {
  bookingStatusTone,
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

function shouldShowFlightFirst(
  nextFlight: FlightBookingItem | null,
  nextStay: HotelReservationSummary | null,
): boolean {
  if (nextFlight && !nextStay) {
    return true;
  }
  if (!nextFlight || !nextStay) {
    return false;
  }

  const flightTime = Date.parse(
    nextFlight.segments[0]?.departure.timestamp ?? "",
  );
  const hotelTime = Date.parse(nextStay.checkIn);
  if (!Number.isNaN(flightTime) && !Number.isNaN(hotelTime)) {
    return flightTime <= hotelTime;
  }
  return true;
}

interface FlightBookingSummaryProps {
  booking: FlightBookingItem;
  totalUpcoming: number;
}

function FlightBookingSummary({
  booking,
  totalUpcoming,
}: FlightBookingSummaryProps) {
  const outbound = booking.segments[0];
  if (!outbound) {
    return null;
  }

  const dep = parseLocalTime(outbound.departure.localTime);
  const arr = parseLocalTime(outbound.arrival.localTime);
  let dayOffset: string | undefined;
  if (dep.date && arr.date && arr.date > dep.date) {
    dayOffset = "+1";
  }

  let stopsLabel = "One way";
  if (booking.segments.length > 1) {
    stopsLabel = "Round trip";
  }

  let referencePrefix = "";
  if (booking.reference) {
    referencePrefix = `Ref ${booking.reference} · `;
  }

  let moreUpcomingLabel = "";
  if (totalUpcoming > 1) {
    moreUpcomingLabel = ` · +${totalUpcoming - 1} more`;
  }

  let route = (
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
      duration={formatDuration(outbound.departure.timestamp, outbound.arrival.timestamp)}
      stopsLabel={stopsLabel}
    />
  );
  const ticketIssued = hasIssuedFlightTicket(booking.status);
  if (ticketIssued) {
    route = <FlightTicket segment={outbound} segmentIndex={0} reference={booking.reference} />;
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Tag>
          <PlaneIcon size={12} className="mr-1 inline-block" />
          Flight
        </Tag>
        <Badge tone={bookingStatusTone(booking.status)}>{booking.status}</Badge>
      </div>

      {!ticketIssued && (
        <MetaText tabular>
          {outbound.airlineName} · {outbound.flightNumber} ·{" "}
          {formatShortDateUtc(dep.date)}
        </MetaText>
      )}

      <Link
        href={ROUTES.flightBookingDetails(booking.id)}
        className="dash-booking-link"
        aria-label={`View flight ${outbound.flightNumber} from ${outbound.departure.iataCode} to ${outbound.arrival.iataCode}`}
      >
        {route}
      </Link>

      <MetaText tabular>
        {!ticketIssued && referencePrefix}
        {outbound.cabinName} · {formatCents(booking.total)}
        {moreUpcomingLabel}
      </MetaText>
    </>
  );
}

interface HotelBookingSummaryProps {
  reservation: HotelReservationSummary;
  totalUpcoming: number;
}

function HotelBookingSummary({
  reservation,
  totalUpcoming,
}: HotelBookingSummaryProps) {
  const status = normalizeHotelStatus(reservation.status);
  const booked = status === "Confirmed" || status === "Completed";
  let nightLabel = "nights";
  if (reservation.nights === 1) {
    nightLabel = "night";
  }

  let roomLabel = "rooms";
  if (reservation.rooms.length === 1) {
    roomLabel = "room";
  }

  let moreUpcomingLabel = "";
  if (totalUpcoming > 1) {
    moreUpcomingLabel = ` · +${totalUpcoming - 1} more`;
  }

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

      {booked && <HotelStayCard reservation={reservation} showHotelName={false} />}
      <MetaText tabular>
        {!booked && (
          <>
            {formatShortDateUtc(reservation.checkIn)} –{" "}
            {formatShortDateUtc(reservation.checkOut)} ·{" "}
          </>
        )}
        {reservation.nights} {nightLabel}
      </MetaText>

      <MetaText tabular>
        {!booked && <>Ref {reservation.reference} · </>}
        {reservation.rooms.length} {roomLabel} ·{" "}
        {formatCents(reservation.total)}
        {moreUpcomingLabel}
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
  let footer: ReactNode;
  let content: ReactNode;
  if (showFlight && nextFlight) {
    let primaryFlightAction: ReactNode;
    if (nextFlightStatus === "Pending Payment") {
      primaryFlightAction = (
        <ButtonLink
          href={ROUTES.paymentCheckout("flight", nextFlight.id)}
          variant="primary"
          size="sm"
        >
          Complete payment
        </ButtonLink>
      );
    } else if (nextFlightStatus === "Confirmed") {
      primaryFlightAction = (
        <a
          href={getFlightETicketUrl(nextFlight.id)}
          className="dash-card-link"
          download
        >
          <DownloadIcon size={14} />
          Download e-ticket
        </a>
      );
    } else {
      primaryFlightAction = (
        <Link
          href={ROUTES.flightBookingDetails(nextFlight.id)}
          className="dash-card-link"
        >
          View booking
          <ArrowRightIcon size={14} />
        </Link>
      );
    }

    footer = (
      <>
        {primaryFlightAction}

        <Link
          href={ROUTES.flightBookingDetails(nextFlight.id)}
          className="dash-card-link-quiet"
        >
          Manage booking
        </Link>
      </>
    );

    content = (
      <FlightBookingSummary
        booking={nextFlight}
        totalUpcoming={totalUpcoming}
      />
    );
  } else if (nextStay) {
    footer = (
      <>
        <Link href={ROUTES.hotelBooking(nextStay.id)} className="dash-card-link">
          View reservation
          <ArrowRightIcon size={14} />
        </Link>
        <Link href={ROUTES.bookings} className="dash-card-link-quiet">
          All bookings
        </Link>
      </>
    );

    content = (
      <HotelBookingSummary
        reservation={nextStay}
        totalUpcoming={totalUpcoming}
      />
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
          Your booked flights and hotel reservations will appear here once
          confirmed.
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
