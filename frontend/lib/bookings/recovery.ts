import type { FlightBookingItem, HotelReservationDetail } from "@/lib/api";
import { ROUTES } from "@/lib/routes";

export function flightSearchForBooking(booking: FlightBookingItem | null) {
  if (!booking) return ROUTES.flights;
  const outbound = booking.segments[0];
  if (!outbound?.departure.airportId || !outbound.arrival.airportId) return ROUTES.flights;

  const query = new URLSearchParams({
    departureAirportId: outbound.departure.airportId,
    arrivalAirportId: outbound.arrival.airportId,
    departureDate: outbound.departure.localTime.slice(0, 10),
    adults: String(booking.passengers.filter(({ type }) => type === "adult").length || 1),
    children: String(booking.passengers.filter(({ type }) => type === "child").length),
    infants: String(booking.passengers.filter(({ type }) => type === "infant").length),
    cabin: outbound.cabinName,
  });
  const returning = booking.segments[1];
  if (returning) query.set("returnDate", returning.departure.localTime.slice(0, 10));
  return `${ROUTES.flights}?${query}`;
}

export function hotelSearchForBooking(booking: HotelReservationDetail | null) {
  if (!booking?.hotel) return ROUTES.hotels;
  return ROUTES.hotel(booking.hotel.id, {
    checkIn: booking.checkIn.slice(0, 10),
    checkOut: booking.checkOut.slice(0, 10),
    guests: booking.guests.adults + booking.guests.children,
    rooms: booking.rooms.length,
  });
}
