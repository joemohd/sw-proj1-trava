import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, Suspense, type ReactNode } from "react";
import { ApiError, getFlightDetails } from "@/lib/api";
import type { FlightDetailsResponse } from "@/lib/api";
import { PublicShell } from "@/components/layout/PublicShell";
import {
  Badge,
  Breadcrumbs,
  ButtonLink,
  EmptyState,
  FlightRoute,
  Heading,
  SkeletonBlock,
  SkeletonLine,
} from "@/components/ui";
import { formatCents, formatDuration, formatShortDateUtc, parseLocalTime } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { FlightDetailActions } from "@/components/flights/FlightDetailActions";
import {
  readFlightSearchValues,
  serializeFlightSearchValues,
  type FlightSearchQuery,
} from "@/components/flights/flight-search-helpers";

interface FlightRouteParams {
  id: string;
}

interface FlightDetailsPageProps {
  params: Promise<FlightRouteParams>;
  searchParams: Promise<FlightSearchQuery>;
}

const getFlight = cache(
  async (id: string): Promise<FlightDetailsResponse | null> => {
    try {
      return await getFlightDetails(id);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return null;
      }
      throw error;
    }
  },
);

export async function generateMetadata({
  params,
}: Pick<FlightDetailsPageProps, "params">): Promise<Metadata> {
  const { id } = await params;
  const flight = await getFlight(id);
  if (flight) {
    return {
      title: `${flight.airline.name} ${flight.number} — Flights — Trava`,
      description: `${flight.departure.iataCode} to ${flight.arrival.iataCode}, with airport-local times and available cabin options.`,
    };
  }
  return { title: "Flight not found — Trava" };
}

function FlightDetailSkeleton() {
  return (
    <div
      className="app-container flights-page"
      role="status"
      aria-busy="true"
      aria-label="Loading flight"
    >
      <SkeletonLine variant="short" />
      <SkeletonLine variant="title" />
      <SkeletonBlock className="flight-panel-skeleton" />
    </div>
  );
}

interface FlightLocalRouteProps {
  flight: FlightDetailsResponse;
}

function dayOffsetLabel(fromDate: string, toDate: string): string | undefined {
  const from = Date.parse(`${fromDate}T00:00:00Z`);
  const to = Date.parse(`${toDate}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) {
    return undefined;
  }
  const diff = Math.round((to - from) / 86_400_000);
  if (diff > 0) {
    return `+${diff}`;
  }
  return undefined;
}

function FlightLocalRoute({ flight }: FlightLocalRouteProps) {
  const dep = parseLocalTime(flight.departure.localTime);
  const arr = parseLocalTime(flight.arrival.localTime);
  const dayOffset = dayOffsetLabel(dep.date, arr.date);
  return (
    <FlightRoute
      className="flight-detail-route"
      departure={{
        time: dep.time,
        label: `${flight.departure.iataCode} · ${flight.departure.timeZone}`,
      }}
      arrival={{
        time: arr.time,
        label: `${flight.arrival.iataCode} · ${flight.arrival.timeZone}`,
        dayOffset,
      }}
      duration={formatDuration(flight.departure.timestamp, flight.arrival.timestamp)}
    />
  );
}

async function FlightDetailsContent({
  params,
  searchParams,
}: FlightDetailsPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const flight = await getFlight(id);
  if (!flight) {
    notFound();
  }

  const search = readFlightSearchValues(query);
  let flightsHref: string = ROUTES.flights;
  if (search.departureAirportId && search.arrivalAirportId && search.departureDate) {
    flightsHref = `${ROUTES.flights}?${serializeFlightSearchValues(search).toString()}`;
  }

  let statusTone: "success" | "warning" = "warning";
  if (flight.status.toLowerCase() === "scheduled") {
    statusTone = "success";
  }

  let cabinsContent: ReactNode;
  if (flight.cabins.length) {
    cabinsContent = (
      <div className="flight-detail-cabins">
        {flight.cabins.map((cabin) => {
          let effectiveBagWeight = flight.maxBagWeight;
          if (cabin.freeBagWeight > 0) {
            effectiveBagWeight = cabin.freeBagWeight;
          }
          let bagUnit = "bags";
          if (cabin.freeBagCount === 1) {
            bagUnit = "bag";
          }
          const requiredSeats = Math.max(1, search.adults + search.children);
          let cabinActions: ReactNode;
          if (flight.status.toLowerCase() === "scheduled") {
            cabinActions = (
              <FlightDetailActions
                flightId={flight.id}
                cabins={[{ name: cabin.name, availableSeats: cabin.availableSeats }]}
                search={search}
                requiredSeats={requiredSeats}
              />
            );
          } else {
            cabinActions = <p className="meta-text">This flight is not currently bookable.</p>;
          }

          return (
            <article className="flight-detail-cabin" key={cabin.name}>
              <div className="flight-cabin-heading">
                <Heading as="h3" scale="h3">{cabin.name}</Heading>
                <strong className="flight-fare tabular-val">{formatCents(cabin.seatPrice)}</strong>
              </div>
              <dl className="flight-detail-specs">
                <div>
                  <dt>Seats remaining</dt>
                  <dd className="tabular-val">{cabin.availableSeats} of {cabin.seatCount}</dd>
                </div>
                <div>
                  <dt>Checked baggage included</dt>
                  <dd>
                    {cabin.freeBagCount} {bagUnit} · up to {effectiveBagWeight} kg each
                  </dd>
                </div>
              </dl>
              {cabinActions}
            </article>
          );
        })}
      </div>
    );
  } else {
    cabinsContent = (
      <EmptyState
        title="No cabins are available"
        description="This flight cannot be booked at the moment."
        action={<ButtonLink href={ROUTES.flights} variant="secondary">Back to search</ButtonLink>}
      />
    );
  }

  let cancellationPolicyContent: ReactNode;
  if (flight.cancellationPolicy.length) {
    cancellationPolicyContent = (
      <ul className="flight-policy-list">
        {flight.cancellationPolicy.map((tier) => (
          <li key={tier.daysBeforeDeparture}>
            <span>At least {tier.daysBeforeDeparture} days before departure</span>
            <strong className="tabular-val">{tier.refundPercentage}% refund</strong>
          </li>
        ))}
      </ul>
    );
  } else {
    cancellationPolicyContent = <p>No cancellation refunds are available under the current policy.</p>;
  }

  const departureLocal = parseLocalTime(flight.departure.localTime);
  const arrivalLocal = parseLocalTime(flight.arrival.localTime);

  return (
    <div className="app-container flights-page flight-details-page">
      <Breadcrumbs
        items={[
          { label: "Flights", href: flightsHref },
          { label: `${flight.airline.iataCode} ${flight.number}` },
        ]}
      />
      <header className="flight-detail-heading">
        <div>
          <p className="eyebrow">Flight details</p>
          <Heading as="h1">{flight.departure.iataCode} to {flight.arrival.iataCode}</Heading>
          <p className="flights-page-intro">
            {flight.airline.name} · {flight.airline.iataCode} {flight.number}
          </p>
        </div>
        <Badge
          tone={statusTone}
        >
          {flight.status.charAt(0).toUpperCase() + flight.status.slice(1)}
        </Badge>
      </header>

      <section className="flight-detail-route-panel" aria-label="Flight schedule">
        <div className="flight-detail-airports">
          <div>
            <p className="eyebrow">Departure</p>
            <h2>{flight.departure.airportName}</h2>
            <p>{formatShortDateUtc(departureLocal.date)} {departureLocal.time} · {flight.departure.timeZone}</p>
          </div>
          <div>
            <p className="eyebrow">Arrival</p>
            <h2>{flight.arrival.airportName}</h2>
            <p>{formatShortDateUtc(arrivalLocal.date)} {arrivalLocal.time} · {flight.arrival.timeZone}</p>
          </div>
        </div>
        <FlightLocalRoute flight={flight} />
      </section>

      <section className="flight-detail-section" aria-labelledby="cabin-heading">
        <div className="flight-results-heading">
          <div>
            <p className="eyebrow">Choose your cabin</p>
            <Heading as="h2" id="cabin-heading" scale="h3">Cabin categories</Heading>
          </div>
          <span className="meta-text">
            Seat fares are in USD; infants pay 10% of the cabin fare
          </span>
        </div>
        {cabinsContent}
      </section>

      <section className="flight-detail-policies" aria-labelledby="baggage-policy-heading">
        <div>
          <p className="eyebrow">Before you travel</p>
          <Heading as="h2" id="baggage-policy-heading" scale="h3">Extra baggage</Heading>
          <p>
            Each additional bag costs {formatCents(flight.baggagePolicy.priceExtraBag)} per flight segment.
            You may add up to {flight.baggagePolicy.maxExtraBagCount} extra bags per passenger;
            each bag must stay within the booked cabin&apos;s weight allowance.
          </p>
        </div>
        <div>
          <p className="eyebrow">Refund terms</p>
          <Heading as="h2" scale="h3">Cancellation policy</Heading>
          {cancellationPolicyContent}
          <p className="meta-text">
            The highest matching threshold applies; if none applies, the refund is 0%.
          </p>
        </div>
      </section>
    </div>
  );
}

export default function FlightDetailsPage(props: FlightDetailsPageProps) {
  return (
    <PublicShell mainLabel="Flight details">
      <Suspense fallback={<FlightDetailSkeleton />}>
        <FlightDetailsContent {...props} />
      </Suspense>
    </PublicShell>
  );
}
