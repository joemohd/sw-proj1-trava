import { Suspense } from "react";
import { CABIN_TYPES, MAX_PASSENGERS_PER_BOOKING } from "@/lib/api";
import { SkeletonBlock, SkeletonLine } from "@/components/ui";
import { FlightBookingScreen } from "@/components/flights/FlightBookingScreen";
import type { BookingLegSelection } from "@/components/flights/FlightBookingScreen";
import { ROUTES } from "@/lib/routes";
import {
  queryStringValue,
  readFlightSearchValues,
  serializeFlightSearchValues,
  serializeFlightSearchQuery,
  type FlightSearchQuery,
} from "@/components/flights/flight-search-helpers";

interface FlightBookPageProps {
  searchParams: Promise<FlightSearchQuery>;
}

function countValue(value: string | string[] | undefined, fallback: number): number {
  const parsed = Number(queryStringValue(value));
  if (Number.isInteger(parsed) && parsed >= 0) {
    return parsed;
  }
  return fallback;
}

async function FlightBookContent({ searchParams }: FlightBookPageProps) {
  const query = await searchParams;
  const outboundFlightId = queryStringValue(query.outboundFlightId);
  const outboundCabin = queryStringValue(query.outboundCabin);
  const returnFlightId = queryStringValue(query.returnFlightId);
  const returnCabin = queryStringValue(query.returnCabin);
  const allowedCabins: readonly string[] = CABIN_TYPES;
  const legs: BookingLegSelection[] = [];

  if (outboundFlightId && allowedCabins.includes(outboundCabin)) {
    legs.push({
      flightId: outboundFlightId,
      cabinName: outboundCabin as BookingLegSelection["cabinName"],
    });
  }
  if (returnFlightId && allowedCabins.includes(returnCabin)) {
    legs.push({
      flightId: returnFlightId,
      cabinName: returnCabin as BookingLegSelection["cabinName"],
    });
  }

  const hasReturnFlight = Boolean(returnFlightId);
  const hasReturnCabin = Boolean(returnCabin);
  const invalidReturnLeg =
    hasReturnFlight !== hasReturnCabin ||
    (hasReturnFlight && !allowedCabins.includes(returnCabin));
  const invalidLegs =
    !outboundFlightId ||
    !allowedCabins.includes(outboundCabin) ||
    invalidReturnLeg ||
    legs.length === 0;
  let selectionError: string | undefined;
  if (invalidLegs) {
    selectionError =
      "Select an available flight and cabin from search results before entering passenger details.";
  }
  const adults = countValue(query.adults, 1);
  const children = countValue(query.children, 0);
  const infants = countValue(query.infants, 0);
  const total = adults + children + infants;
  const search = serializeFlightSearchQuery(query);
  let passengerCounts = { adults: 1, children: 0, infants: 0 };
  if (total > 0 && total <= MAX_PASSENGERS_PER_BOOKING) {
    passengerCounts = { adults, children, infants };
  }
  let loginNextPath: string = ROUTES.flightBook;
  if (search) {
    loginNextPath = `${ROUTES.flightBook}?${search}`;
  }

  const criteria = readFlightSearchValues(query);
  let searchHref: string = ROUTES.flights;
  if (criteria.departureDate && criteria.departureAirportId && criteria.arrivalAirportId) {
    searchHref = `${ROUTES.flights}?${serializeFlightSearchValues(criteria)}`;
  }

  return (
    <FlightBookingScreen
      searchHref={searchHref}
      legs={legs}
      passengerCounts={passengerCounts}
      loginNextPath={loginNextPath}
      selectionError={selectionError}
    />
  );
}

export default function FlightBookPage(props: FlightBookPageProps) {
  return (
    <Suspense
      fallback={
        <div className="app-container flights-page">
          <SkeletonLine variant="title" />
          <SkeletonBlock className="flight-panel-skeleton" />
        </div>
      }
    >
      <FlightBookContent {...props} />
    </Suspense>
  );
}
