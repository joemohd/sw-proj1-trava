import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/routes";

/**
 * Keeps legacy `/bookings/flights` links (e.g. from FlightCheckout) working
 * by landing on the unified My Bookings page pre-filtered to flights.
 */
export default function MyFlightBookingsRedirectPage() {
  redirect(`${ROUTES.bookings}?type=flights`);
}
