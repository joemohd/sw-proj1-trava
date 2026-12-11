import type { HotelReservationDetail } from "@/lib/api";
import { formatCents, formatShortDateUtc } from "@/lib/format";
import { guestsLabel, roomGuestsLabel, roomLabel } from "@/lib/hotels/reservations";

export interface StaySummaryProps {
  booking: HotelReservationDetail;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  totalLabel: string;
}

export function StaySummary({ booking, checkInTime, checkOutTime, totalLabel }: StaySummaryProps) {
  return (
    <>
      <dl className="hotel-detail-facts">
        <div>
          <dt>Check-in</dt>
          <dd>
            {formatShortDateUtc(booking.checkIn)}
            {checkInTime && <span className="hotel-detail-time"> · from {checkInTime}</span>}
          </dd>
        </div>
        <div>
          <dt>Check-out</dt>
          <dd>
            {formatShortDateUtc(booking.checkOut)}
            {checkOutTime && <span className="hotel-detail-time"> · by {checkOutTime}</span>}
          </dd>
        </div>
        <div>
          <dt>Nights</dt>
          <dd>{booking.nights}</dd>
        </div>
        <div>
          <dt>Guests</dt>
          <dd>{guestsLabel(booking.guests)}</dd>
        </div>
      </dl>

      <ul className="hotel-detail-rooms" aria-label="Rooms">
        {booking.rooms.map((room, index) => (
          <li key={room.roomId}>
            <span>
              <span className="hotel-detail-room-name">{roomLabel(room, index)}</span>
              <span className="hotel-detail-room-guests">{roomGuestsLabel(room)}</span>
            </span>
            {typeof room.price === "number" && (
              <span className="hotel-summary-amount">{formatCents(room.price)}</span>
            )}
          </li>
        ))}
      </ul>

      <p className="hotel-summary-total">
        <span>{totalLabel}</span>
        <span className="hotel-summary-total-amount">{formatCents(booking.total)}</span>
      </p>
    </>
  );
}
