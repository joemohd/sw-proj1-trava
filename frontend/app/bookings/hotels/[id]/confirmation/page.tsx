import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import "@/styles/hotels.css";
import "@/styles/hotel-bookings.css";
import "@/styles/payments.css";
import { HotelConfirmationView } from "@/components/bookings/hotels/HotelConfirmationView";
import { PaymentPageFallback } from "@/components/payments/PaymentPageFallback";
import { loadReservationForPayment } from "@/lib/hotels/server-data";

export const metadata: Metadata = {
  title: "Reservation confirmation — Trava",
  robots: { index: false },
};

interface HotelBookingRouteParams {
  id: string;
}

interface ConfirmationPageProps {
  params: Promise<HotelBookingRouteParams>;
}

async function Confirmation({ params }: ConfirmationPageProps) {
  const { id } = await params;
  const { booking, policies, missing } = await loadReservationForPayment(id);
  if (missing) {
    notFound();
  }
  return <HotelConfirmationView bookingId={id} initialBooking={booking} initialPolicies={policies} />;
}

export default function HotelConfirmationPage({ params }: ConfirmationPageProps) {
  return (
    <Suspense fallback={<PaymentPageFallback label="Loading confirmation" narrow />}>
      <Confirmation params={params} />
    </Suspense>
  );
}
