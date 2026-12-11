"use client";

import Link from "next/link";
import {
  ArrowRightIcon,
  Badge,
  ButtonLink,
  DownloadIcon,
  FlightRoute,
  PlaneIcon,
} from "@/components/ui";
import { getFlightETicketUrl, type FlightBookingItem } from "@/lib/api/flight-bookings";
import { formatCents, formatDuration } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { FlightTicket, hasIssuedFlightTicket } from "./FlightTicket";
import {
  bookingStatus,
  holdSecondsLeft,
  plural,
  referenceLabel,
  routeTitle,
  segmentEndpoints,
  segmentLabel,
  statusTone,
} from "./flight-booking-helpers";

export interface FlightBookingCardProps {
  booking: FlightBookingItem;
  archived?: boolean;
  now: number;
}

export function FlightBookingCard({
  booking,
  archived = false,
  now,
}: FlightBookingCardProps) {
  const status = bookingStatus(booking);
  const ticketIssued = hasIssuedFlightTicket(status);
  const titleId = `flight-booking-${booking.id}`;
  const outbound = booking.segments[0];
  const holdLeft = holdSecondsLeft(booking.holdExpiresAt, now);
  const canPay = status === "Pending Payment" && holdLeft !== null && holdLeft > 0;
  let archivedAttr: "true" | undefined = undefined;
  if (archived) {
    archivedAttr = "true";
  }
  let tripKindLabel = "One way";
  if (booking.segments.length > 1) {
    tripKindLabel = "Round trip";
  }

  return (
    <article
      className="booking-card"
      data-archived={archivedAttr}
      aria-labelledby={titleId}
    >
      <div className="booking-card-top">
        <div className="booking-card-kicker">
          <span className="booking-kind-label">
            <PlaneIcon size={14} aria-hidden="true" />
            {tripKindLabel}
          </span>
          {(!ticketIssued || !outbound) && (
            <span className="booking-ref">{referenceLabel(booking)}</span>
          )}
        </div>
        <Badge tone={statusTone(status)} dot>
          {status}
        </Badge>
      </div>

      <div className="booking-card-body">
        <div className="booking-card-main">
          <h3 id={titleId} className="booking-card-title">
            <Link
              href={ROUTES.flightBookingDetails(booking.id)}
              className="booking-card-stretched-link"
            >
              {routeTitle(booking)}
            </Link>
          </h3>

          <ol className="fb-card-legs">
            {booking.segments.map((segment, index) => {
              const key = `${segment.flightId}-${index}`;
              if (ticketIssued) {
                return (
                  <li key={key} className="fb-card-leg">
                    <FlightTicket segment={segment} segmentIndex={index} reference={booking.reference} />
                  </li>
                );
              }
              const ends = segmentEndpoints(segment);
              return (
                <li key={`${segment.flightId}-${index}`} className="fb-card-leg">
                  <p className="fb-leg-meta">
                    <span className="fb-leg-label">{segmentLabel(index)}</span>
                    <span>{ends.dateLabel}</span>
                    <span>
                      {segment.airlineName} {segment.flightNumber}
                    </span>
                  </p>
                  <FlightRoute
                    departure={ends.departure}
                    arrival={ends.arrival}
                    duration={formatDuration(
                      segment.departure.timestamp,
                      segment.arrival.timestamp,
                    )}
                    stopsLabel="Direct"
                  />
                </li>
              );
            })}
          </ol>
        </div>

        <div className="booking-card-aside">
          <span className="booking-card-price-label">Total</span>
          <span className="booking-card-price">{formatCents(booking.total)}</span>
          <span className="booking-card-meta">
            {outbound?.cabinName ?? "Cabin"} ·{" "}
            {plural(booking.passengers.length, "passenger", "passengers")}
          </span>
        </div>
      </div>

      <footer className="booking-card-footer">
        <div className="booking-card-actions">
          {canPay && (
            <ButtonLink
              href={ROUTES.flightCheckout(booking.id)}
              variant="primary"
              size="sm"
            >
              Complete payment
            </ButtonLink>
          )}
          {status === "Confirmed" && (
            <a
              href={getFlightETicketUrl(booking.id)}
              className="booking-inline-link"
              download
            >
              <DownloadIcon size={14} aria-hidden="true" />
              Download e-ticket
            </a>
          )}
        </div>

        <span className="booking-card-hint" aria-hidden="true">
          View details
          <ArrowRightIcon size={14} />
        </span>
      </footer>
    </article>
  );
}
