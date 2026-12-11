import type { FlightBookingItem } from "@/lib/api";
import { buildQueryHref } from "@/lib/query";
import { ROUTES } from "@/lib/routes";

/** Restore the known trip criteria without carrying over an expired hold or flight selection. */
export function flightBookingSearchHref(booking: FlightBookingItem | null): string {
  const outbound = booking?.segments[0];
  if (!booking || !outbound) return ROUTES.flights;

  const counts = { adults: 0, children: 0, infants: 0 };
  for (const passenger of booking.passengers) {
    if (passenger.type === "child") counts.children++;
    else if (passenger.type === "infant") counts.infants++;
    else counts.adults++;
  }

  const inbound = booking.segments[1];
  const cabin = !inbound || inbound.cabinName === outbound.cabinName ? outbound.cabinName : undefined;

  return buildQueryHref(ROUTES.flights, {
    departureAirportId: outbound.departure.airportId,
    arrivalAirportId: outbound.arrival.airportId,
    departureDate: outbound.departure.localTime.slice(0, 10),
    returnDate: inbound?.departure.localTime.slice(0, 10),
    cabin,
    ...counts,
  });
}
