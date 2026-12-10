import Link from "next/link";
import { Badge, ButtonLink } from "@/components/ui";
import type { HotelReservationSummary } from "@/lib/api";
import { formatCents, formatShortDateUtc } from "@/lib/format";
import { hotelCheckoutHref } from "@/lib/hotels/booking";
import {
  formatTime,
  guestsLabel,
  isStatus,
  plural,
  statusDisplay,
} from "@/lib/hotels/reservations";
import { ROUTES } from "@/lib/routes";

/**
 * One reservation in "My hotel reservations" (HTL-20): reference, hotel,
 * dates, nights, rooms, guests, total and status, with next actions.
 */
export function ReservationCard({ reservation }: { reservation: HotelReservationSummary }) {
  const status = statusDisplay(reservation.status);
  const pending = isStatus(reservation.status, "Pending Payment");
  const detailHref = ROUTES.hotelBooking(reservation.id);
  const hotelName = reservation.hotel?.name ?? "Hotel no longer listed";

  return (
    <article className="hotel-reservation" aria-labelledby={`reservation-${reservation.id}`}>
      <header className="hotel-reservation-head">
        <div className="hotel-reservation-title">
          <h2 id={`reservation-${reservation.id}`} className="hotel-reservation-hotel">
            <Link href={detailHref}>{hotelName}</Link>
          </h2>
          <p className="hotel-reservation-ref">
            Ref. <span className="hotel-ref-code">{reservation.reference}</span>
          </p>
        </div>
        <Badge tone={status.tone} dot>
          {status.label}
        </Badge>
      </header>

      <dl className="hotel-reservation-facts">
        <div>
          <dt>Dates</dt>
          <dd>
            {formatShortDateUtc(reservation.checkIn)} – {formatShortDateUtc(reservation.checkOut)}
          </dd>
        </div>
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
        {pending && (
          <>
            <ButtonLink href={hotelCheckoutHref(reservation.id)} variant="primary" size="sm">
              Complete payment
            </ButtonLink>
            {reservation.holdExpiresAt && (
              <span className="hotel-reservation-hold">
                Held until {formatTime(reservation.holdExpiresAt)}
              </span>
            )}
          </>
        )}
        <Link href={detailHref} className="hotel-text-link">
          View details
          <span className="sr-only"> for {hotelName}, {plural(reservation.nights, "night", "nights")}</span>
        </Link>
      </footer>
    </article>
  );
}
