import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import "@/styles/hotels.css";
import "@/styles/hotel-bookings.css";
import { HotelReservationDetailView } from "@/components/bookings/hotels/HotelReservationDetailView";
import { ReservationsSkeleton } from "@/components/bookings/hotels/ReservationsSkeleton";
import type { HotelReservationDetail } from "@/lib/api";
import { getServerHotelBooking, type ServerFetchResult } from "@/lib/api/server";
import { getCachedHotel } from "@/lib/hotels/server-data";

export const metadata: Metadata = {
  title: "Hotel reservation — Trava",
  robots: { index: false },
};

interface HotelReservationRouteParams {
  id: string;
}

interface ReservationPageProps {
  params: Promise<HotelReservationRouteParams>;
}

/**
 * Dynamic SSR (ACC-11): the reservation with the user's session, plus the
 * hotel's current check-in and check-out times (HTL-09).
 * Another user's reservation is a 404.
 */
async function ReservationDetail({ params }: ReservationPageProps) {
  const { id } = await params;
  let result: ServerFetchResult<HotelReservationDetail> | null = null;
  try {
    result = await getServerHotelBooking(id);
  } catch {
  }
  if (result?.kind === "not-found") {
    notFound();
  }

  let booking: HotelReservationDetail | null = null;
  if (result?.kind === "ok") {
    booking = result.data;
  }

  let hotel = null;
  if (booking?.hotel) {
    hotel = await getCachedHotel(booking.hotel.id).catch(() => null);
  }

  let initialPolicies = null;
  if (hotel) {
    initialPolicies = {
      checkInTime: hotel.checkInTime,
      checkOutTime: hotel.checkOutTime,
    };
  }

  return (
    <HotelReservationDetailView
      bookingId={id}
      initialBooking={booking}
      initialPolicies={initialPolicies}
    />
  );
}

export default function HotelReservationPage({ params }: ReservationPageProps) {
  return (
    <Suspense fallback={<ReservationsSkeleton rows={2} />}>
      <ReservationDetail params={params} />
    </Suspense>
  );
}
