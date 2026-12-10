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

interface ReservationPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Dynamic SSR (ACC-11): the reservation with the user's session, plus the
 * hotel's current policies (cached public data) for times and the refund
 * preview (HTL-09, HTL-21). Another user's reservation is a 404.
 */
async function ReservationDetail({ params }: ReservationPageProps) {
  const { id } = await params;
  let result: ServerFetchResult<HotelReservationDetail> | null = null;
  try {
    result = await getServerHotelBooking(id);
  } catch {
    // Backend unavailable: the client view retries and shows an error.
  }
  if (result?.kind === "not-found") notFound();

  const booking = result?.kind === "ok" ? result.data : null;
  const hotel = booking?.hotel ? await getCachedHotel(booking.hotel.id).catch(() => null) : null;

  return (
    <HotelReservationDetailView
      bookingId={id}
      initialBooking={booking}
      initialPolicies={
        hotel
          ? {
              checkInTime: hotel.checkInTime,
              checkOutTime: hotel.checkOutTime,
              cancellationTiers: hotel.cancellationTiers,
            }
          : null
      }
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
