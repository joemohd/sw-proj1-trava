import type { Metadata } from "next";
import { Suspense } from "react";
import "@/styles/hotels.css";
import "@/styles/hotel-bookings.css";
import { HotelReservationsView } from "@/components/bookings/hotels/HotelReservationsView";
import { ReservationsSkeleton } from "@/components/bookings/hotels/ReservationsSkeleton";
import type { HotelReservationGroupsResponse } from "@/lib/api";
import { getServerHotelBookings } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "My hotel reservations — Trava",
  robots: { index: false },
};

/**
 * Dynamic SSR with the user's session (ACC-11, milestone-2). If the server
 * can't authenticate (expired access token) the client view loads the list
 * itself, refreshing the session or redirecting to login.
 */
async function Reservations() {
  let initialData: HotelReservationGroupsResponse | null = null;
  try {
    const result = await getServerHotelBookings();
    if (result.kind === "ok") initialData = result.data;
  } catch {
    // Backend unavailable: the client view shows its own error and retry.
  }
  return <HotelReservationsView initialData={initialData} />;
}

export default function HotelReservationsPage() {
  return (
    <Suspense fallback={<ReservationsSkeleton />}>
      <Reservations />
    </Suspense>
  );
}
