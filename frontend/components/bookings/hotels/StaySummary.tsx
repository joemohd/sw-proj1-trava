import type { HotelReservationDetail } from "@/lib/api";
import { formatCents } from "@/lib/format";
import { guestsLabel, roomGuestsLabel, roomLabel } from "@/lib/hotels/reservations";

export interface StaySummaryProps {
  booking: HotelReservationDetail;
}

export function StaySummary({ booking }: StaySummaryProps) {
  return (
    <>
      <dl className="hotel-detail-facts">
        <div>
          <dt>Nights</dt>
          <dd>{booking.nights}</dd>
        </div>
        <div>
          <dt>Guests</dt>
          <dd>{guestsLabel(booking.guests)}</dd>
        </div>
      </dl>

      <ul className="hotel-detail-rooms receipt-ledger" aria-label="Rooms">
        {booking.rooms.map((room, index) => (
          <li key={room.roomId}>
            <span>
              <span className="hotel-detail-room-name">{roomLabel(room, index)}</span>
              <span className="hotel-detail-room-guests">{roomGuestsLabel(room)}</span>
            </span>
            {typeof room.price === "number" && (
              <span className="hotel-summary-amount receipt-amount">{formatCents(room.price)}</span>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
