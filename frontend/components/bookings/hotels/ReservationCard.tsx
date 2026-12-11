"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, ButtonLink } from "@/components/ui";
import type { HotelReservationSummary } from "@/lib/api";
import { formatCents, formatShortDateUtc } from "@/lib/format";
import {
  guestsLabel,
  holdSecondsLeft,
  isStatus,
  plural,
  statusDisplay,
} from "@/lib/hotels/reservations";
import { ROUTES } from "@/lib/routes";
import { HotelStayCard } from "./HotelStayCard";

export interface ReservationCardProps {
  reservation: HotelReservationSummary;
}

export function ReservationCard({ reservation }: ReservationCardProps) {
  const [now, setNow] = useState(() => Date.now());
  const status = statusDisplay(reservation.status);
  const pending = isStatus(reservation.status, "Pending Payment");
  const booked = isStatus(reservation.status, "Confirmed") || isStatus(reservation.status, "Completed");
  const detailHref = ROUTES.hotelBooking(reservation.id);
  const hotelName = reservation.hotel?.name ?? "Hotel no longer listed";
  const holdSeconds = holdSecondsLeft(reservation.holdExpiresAt, now);
  const hasActiveHold = pending && holdSeconds !== null && holdSeconds > 0;

  useEffect(() => {
    if (!hasActiveHold) {
      return;
    }
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [hasActiveHold]);

  return (
    <article className="hotel-reservation" aria-labelledby={`reservation-${reservation.id}`}>
      <header className="hotel-reservation-head">
        <div className="hotel-reservation-title">
          <h2 id={`reservation-${reservation.id}`} className="hotel-reservation-hotel">
            <Link href={detailHref}>{hotelName}</Link>
          </h2>
          {!booked && (
            <p className="hotel-reservation-ref">
              Ref. <span className="hotel-ref-code">{reservation.reference}</span>
            </p>
          )}
        </div>
        <Badge tone={status.tone} dot>
          {status.label}
        </Badge>
      </header>

      {booked && <HotelStayCard reservation={reservation} showHotelName={false} />}
      <dl className="hotel-reservation-facts">
        {!booked && (
          <div>
            <dt>Dates</dt>
            <dd>
              {formatShortDateUtc(reservation.checkIn)} – {formatShortDateUtc(reservation.checkOut)}
            </dd>
          </div>
        )}
        <div>
          <dt>Nights</dt>
          <dd>{reservation.nights}</dd>
        </div>
        <div>
          <dt>Rooms</dt>
          <dd>{reservation.rooms.length}</dd>
        </div>
        <div>
          <dt>Guests</dt>
          <dd>{guestsLabel(reservation.guests)}</dd>
        </div>
        <div>
          <dt>Total</dt>
          <dd className="hotel-reservation-total">{formatCents(reservation.total)}</dd>
        </div>
      </dl>

      <footer className="hotel-reservation-actions">
        {hasActiveHold && (
          <>
            <ButtonLink href={ROUTES.hotelBookingPay(reservation.id)} variant="primary" size="sm">
              Complete payment
            </ButtonLink>
            <span className="hotel-reservation-hold">
              Held · {Math.ceil(holdSeconds / 60)} min left
            </span>
          </>
        )}
        {pending && !hasActiveHold && (
          <Badge tone="error">Hold expired</Badge>
        )}
        <Link href={detailHref} className="hotel-text-link">
          View details
          <span className="sr-only"> for {hotelName}, {plural(reservation.nights, "night", "nights")}</span>
        </Link>
      </footer>
    </article>
  );
}
