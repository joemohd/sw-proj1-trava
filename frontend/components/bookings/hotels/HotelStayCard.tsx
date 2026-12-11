import "@/styles/hotel-stay-card.css";
import type { HotelReservationSummary } from "@/lib/api/bookings";
import { formatShortDateUtc } from "@/lib/format";

interface HotelStayCardProps {
  reservation: HotelReservationSummary;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  showHotelName?: boolean;
}

export function HotelStayCard({
  reservation,
  checkInTime,
  checkOutTime,
  showHotelName = true,
}: HotelStayCardProps) {
  return (
    <div className="hotel-stay-sleeve">
      <dl className="hotel-stay-insert">
        <div className="hotel-stay-reference">
          <dt>Booking reference</dt>
          <dd>{reservation.reference}</dd>
        </div>
        <div>
          <dt>Check-in</dt>
          <dd>{formatShortDateUtc(reservation.checkIn)}</dd>
          {checkInTime && <dd className="hotel-stay-time">From {checkInTime}</dd>}
        </div>
        <div>
          <dt>Check-out</dt>
          <dd>{formatShortDateUtc(reservation.checkOut)}</dd>
          {checkOutTime && <dd className="hotel-stay-time">By {checkOutTime}</dd>}
        </div>
      </dl>
      {showHotelName && (
        <p className="hotel-stay-name">{reservation.hotel?.name ?? "Hotel reservation"}</p>
      )}
    </div>
  );
}
