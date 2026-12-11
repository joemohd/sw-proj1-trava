import type { Metadata } from "next";
import { Suspense } from "react";
import "@/styles/bookings.css";
import { BookingsSkeleton } from "@/components/bookings/BookingsSkeleton";
import { MyBookingsView } from "@/components/bookings/MyBookingsView";
import {
  extraFlightBookingPageCount,
  mergeFlightBookingPages,
  type FlightBookingListResponse,
  type HotelReservationGroupsResponse,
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
    const first = flightsRes.value.data;
    const maxPages = extraFlightBookingPageCount(first);
    if (maxPages > 1) {
      const pageNumbers = Array.from({ length: maxPages - 1 }, (_, idx) => idx + 2);
      const settled = await Promise.allSettled(
        pageNumbers.map((page) =>
          getServerFlightBookings({ upcomingPage: page, pastPage: page, cancelledPage: page }),
        ),
      );
      const extras: FlightBookingListResponse[] = [];
      for (const item of settled) {
        if (item.status === "fulfilled" && item.value.kind === "ok") {
          extras.push(item.value.data);
        }
      }
      initialFlights = mergeFlightBookingPages(first, extras);
    } else {
      initialFlights = first;
    }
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
