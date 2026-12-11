import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import "@/styles/payments.css";
import { PaymentCheckoutView } from "@/components/payments/PaymentCheckoutView";
import { PaymentPageFallback } from "@/components/payments/PaymentPageFallback";
import { isStatus } from "@/lib/hotels/reservations";
import { loadReservationForPayment } from "@/lib/hotels/server-data";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Hotel checkout — Trava",
  robots: { index: false },
};

interface HotelBookingRouteParams {
  id: string;
}

interface CheckoutPageProps {
  params: Promise<HotelBookingRouteParams>;
}

async function Checkout({ params }: CheckoutPageProps) {
  const { id } = await params;
  const { booking, policies, missing } = await loadReservationForPayment(id);
  if (missing) {
    notFound();
  }
  if (booking && (isStatus(booking.status, "Confirmed") || isStatus(booking.status, "Completed"))) {
    redirect(ROUTES.hotelBookingConfirmation(id));
  }
  return (
    <PaymentCheckoutView
      type="hotel"
      bookingId={id}
      initialHotel={booking}
      initialPolicies={policies}
    />
  );
}

export default function HotelCheckoutPage({ params }: CheckoutPageProps) {
  return (
    <Suspense fallback={<PaymentPageFallback label="Loading checkout" />}>
      <Checkout params={params} />
    </Suspense>
  );
}
