import "@/styles/payments.css";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PaymentCheckoutView } from "@/components/payments/PaymentCheckoutView";
import { PaymentPageFallback } from "@/components/payments/PaymentPageFallback";
import {
  serializeFlightSearchQuery,
  type FlightSearchQuery,
} from "@/components/flights/flight-search-helpers";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Flight checkout — Trava",
  robots: { index: false },
};

interface FlightCheckoutPageProps {
  params: Promise<{ bookingId: string }>;
  searchParams: Promise<FlightSearchQuery>;
}

async function FlightCheckoutContent({
  params,
  searchParams,
}: FlightCheckoutPageProps) {
  const [{ bookingId }, query] = await Promise.all([params, searchParams]);
  const search = serializeFlightSearchQuery(query);
  return (
    <PaymentCheckoutView
      type="flight"
      bookingId={bookingId}
      loginNextPath={`${ROUTES.flightCheckout(bookingId)}${search ? `?${search}` : ""}`}
    />
  );
}

export default function FlightCheckoutPage(props: FlightCheckoutPageProps) {
  return (
    <Suspense fallback={<PaymentPageFallback label="Loading checkout" />}>
      <FlightCheckoutContent {...props} />
    </Suspense>
  );
}
