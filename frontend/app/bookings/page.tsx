import type { Metadata } from "next";
import { Suspense } from "react";
import "@/styles/bookings.css";
import { BookingsSkeleton } from "@/components/bookings/BookingsSkeleton";
import { MyBookingsView } from "@/components/bookings/MyBookingsView";
import type {
  FlightBookingListResponse,
  HotelReservationGroupsResponse,
} from "@/lib/api";
import {
  getServerFlightBookings,
  getServerHotelBookings,
} from "@/lib/api/server";

export const metadata: Metadata = {
  title: "My bookings — Trava",
  robots: { index: false },
};

async function BookingsLoader() {
  let initialFlights: FlightBookingListResponse | null = null;
  let initialHotels: HotelReservationGroupsResponse | null = null;

  const [flightsRes, hotelsRes] = await Promise.allSettled([
    getServerFlightBookings(),
    getServerHotelBookings(),
  ]);

  if (flightsRes.status === "fulfilled" && flightsRes.value.kind === "ok") {
    initialFlights = flightsRes.value.data;
  }
  if (hotelsRes.status === "fulfilled" && hotelsRes.value.kind === "ok") {
    initialHotels = hotelsRes.value.data;
  }

  return (
    <MyBookingsView
      initialFlights={initialFlights}
      initialHotels={initialHotels}
    />
  );
}

export default function MyBookingsPage() {
  return (
    <Suspense fallback={<BookingsSkeleton rows={3} />}>
      <BookingsLoader />
    </Suspense>
  );
}
