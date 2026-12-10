import { Suspense } from "react";
import { SkeletonLine } from "@/components/ui";
import { FlightCheckoutScreen } from "@/components/flights/FlightCheckoutScreen";
import {
  queryStringValue,
  serializeFlightSearchQuery,
  type FlightSearchQuery,
} from "@/components/flights/flight-search-helpers";
import { ROUTES } from "@/lib/routes";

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
    <FlightCheckoutScreen
      bookingId={bookingId}
      initialPaymentId={queryStringValue(query.paymentId)}
      loginNextPath={`${ROUTES.flightCheckout(bookingId)}${search ? `?${search}` : ""}`}
    />
  );
}

export default function FlightCheckoutPage(props: FlightCheckoutPageProps) {
  return (
    <Suspense
      fallback={
        <div className="app-container flights-page">
          <SkeletonLine variant="title" />
          <div className="flight-panel-skeleton" />
        </div>
      }
    >
      <FlightCheckoutContent {...props} />
    </Suspense>
  );
}
