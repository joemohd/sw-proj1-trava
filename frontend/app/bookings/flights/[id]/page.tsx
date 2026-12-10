import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import "@/styles/bookings.css";
import { BookingsSkeleton } from "@/components/bookings/BookingsSkeleton";
import { FlightBookingDetailView } from "@/components/bookings/flights/FlightBookingDetailView";
import type { FlightBookingItem } from "@/lib/api";
import {
  getServerFlightBooking,
  type ServerFetchResult,
} from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Flight booking — Trava",
  robots: { index: false },
};

interface FlightBookingPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Dynamic SSR (ACC-11, FLT-25): loads the signed-in user's flight booking.
 * Another user's booking returns 404.
 */
async function FlightBookingDetail({ params }: FlightBookingPageProps) {
  const { id } = await params;
  let result: ServerFetchResult<FlightBookingItem> | null = null;
  try {
    result = await getServerFlightBooking(id);
  } catch {
    // Backend unavailable: the client view retries and renders an error state.
  }

  if (result?.kind === "not-found") notFound();

  const booking = result?.kind === "ok" ? result.data : null;

  return <FlightBookingDetailView bookingId={id} initialBooking={booking} />;
}

export default function FlightBookingPage({ params }: FlightBookingPageProps) {
  return (
    <Suspense fallback={<BookingsSkeleton rows={2} />}>
      <FlightBookingDetail params={params} />
    </Suspense>
  );
}
