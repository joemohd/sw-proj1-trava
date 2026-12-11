import type { Metadata } from "next";
import { Suspense } from "react";
import { ChangeFlightView } from "@/components/flight-bookings/ChangeFlightView";
import { FlightBookingsSkeleton } from "@/components/flight-bookings/FlightBookingStates";
import { loadFlightBooking } from "@/components/flight-bookings/load-booking";

export const metadata: Metadata = {
  title: "Change flight — Trava",
  robots: { index: false },
};

interface FlightBookingRouteParams {
  id: string;
}

interface ChangePageProps {
  params: Promise<FlightBookingRouteParams>;
}

async function ChangeLoader({ params }: ChangePageProps) {
  const { id } = await params;
  const booking = await loadFlightBooking(id);
  return <ChangeFlightView bookingId={id} initialBooking={booking} />;
}

export default function ChangeFlightPage(props: ChangePageProps) {
  return (
    <Suspense fallback={<FlightBookingsSkeleton rows={2} />}>
      <ChangeLoader {...props} />
    </Suspense>
  );
}
