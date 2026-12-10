import type { Metadata } from "next";
import { Suspense } from "react";
import { FlightBookingsSkeleton } from "@/components/flight-bookings/FlightBookingStates";
import { SeatSelectionView } from "@/components/flight-bookings/SeatSelectionView";
import { loadFlightBooking } from "@/components/flight-bookings/load-booking";

export const metadata: Metadata = {
  title: "Select seats — Trava",
  robots: { index: false },
};

interface SeatsPageProps {
  params: Promise<{ id: string }>;
}

/** Dynamic SSR + client seat map (FLT-28, ACC-11). */
async function SeatsLoader({ params }: SeatsPageProps) {
  const { id } = await params;
  const booking = await loadFlightBooking(id);
  return <SeatSelectionView bookingId={id} initialBooking={booking} />;
}

export default function FlightBookingSeatsPage(props: SeatsPageProps) {
  return (
    <Suspense fallback={<FlightBookingsSkeleton rows={2} />}>
      <SeatsLoader {...props} />
    </Suspense>
  );
}
