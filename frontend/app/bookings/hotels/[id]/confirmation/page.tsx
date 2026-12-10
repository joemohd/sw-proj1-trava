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

interface ConfirmationPageProps {
  params: Promise<{ id: string }>;
}

/** Dynamic SSR with the user's session (HTL-17, PAY-01, PAY-04, ACC-11). Never cached. */
async function Confirmation({ params }: ConfirmationPageProps) {
  const { id } = await params;
  const { booking, policies, missing } = await loadReservationForPayment(id);
  if (missing) notFound();
  return <HotelConfirmationView bookingId={id} initialBooking={booking} initialPolicies={policies} />;
}

export default function HotelConfirmationPage({ params }: ConfirmationPageProps) {
  return (
    <Suspense fallback={<PaymentPageFallback label="Loading confirmation" narrow />}>
      <Confirmation params={params} />
    </Suspense>
  );
}
