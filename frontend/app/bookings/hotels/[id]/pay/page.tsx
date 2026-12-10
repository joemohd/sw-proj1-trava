import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import "@/styles/hotels.css";
import "@/styles/hotel-bookings.css";
import "@/styles/payments.css";
import { HotelCheckoutView } from "@/components/bookings/hotels/HotelCheckoutView";
import { PaymentPageFallback } from "@/components/payments/PaymentPageFallback";
import { isStatus } from "@/lib/hotels/reservations";
import { loadReservationForPayment } from "@/lib/hotels/server-data";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Hotel checkout — Trava",
  robots: { index: false },
};

interface CheckoutPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Dynamic SSR with the user's session (HTL-16, HTL-17, HTL-18, PAY-01, PAY-02,
 * ACC-11). The hold, acceptance and payment are private and never cached.
 */
async function Checkout({ params }: CheckoutPageProps) {
  const { id } = await params;
  const { booking, policies, missing } = await loadReservationForPayment(id);
  if (missing) notFound();
  if (booking && (isStatus(booking.status, "Confirmed") || isStatus(booking.status, "Completed"))) {
    redirect(ROUTES.hotelBookingConfirmation(id));
  }
  return <HotelCheckoutView bookingId={id} initialBooking={booking} initialPolicies={policies} />;
}

export default function HotelCheckoutPage({ params }: CheckoutPageProps) {
  return (
    <Suspense fallback={<PaymentPageFallback label="Loading checkout" />}>
      <Checkout params={params} />
    </Suspense>
  );
}
