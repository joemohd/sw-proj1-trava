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

/**
 * One booking in My Flight Bookings (FLT-25): reference, status, every leg in
 * airport-local time (GEN-06), party size, cabin, total (PAY-04) and the
 * actions that apply to its status (FLT-23, PAY-01).
 */
export function FlightBookingCard({
  booking,
  archived = false,
  now,
}: {
  booking: FlightBookingItem;
  archived?: boolean;
  /** Render-time clock, passed in so every card agrees. */
  now: number;
}) {
  const status = bookingStatus(booking);
  const titleId = `flight-booking-${booking.id}`;
  const outbound = booking.segments[0];
  const holdLeft = holdSecondsLeft(booking.holdExpiresAt, now);
  const canPay = status === "Pending Payment" && holdLeft !== null && holdLeft > 0;

  return (
    <article
      className="booking-card"
      data-archived={archived ? "true" : undefined}
      aria-labelledby={titleId}
    >
      <div className="booking-card-top">
        <div className="booking-card-kicker">
          <span className="booking-kind-label">
            <PlaneIcon size={14} aria-hidden="true" />
            {booking.segments.length > 1 ? "Round trip" : "One way"}
          </span>
          <span className="booking-ref">{referenceLabel(booking)}</span>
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
