"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  CabinType,
  FlightSearchItem,
  SearchFlightsResponse,
} from "@/lib/api";
import {
  Button,
  ButtonLink,
  EmptyState,
  FlightRoute,
  Heading,
  Pagination,
} from "@/components/ui";
import { formatCents, formatDuration } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import {
  serializeFlightSearchValues,
  type FlightSearchValues,
} from "./flight-search-helpers";

interface FlightResultsProps {
  results: SearchFlightsResponse | null;
  search: FlightSearchValues;
  error?: string | null;
}

function timeLabel(flight: FlightSearchItem, leg: "departure" | "arrival") {
  const stop = flight[leg];
  return {
    time: stop.localTime.slice(11, 16),
    label: `${stop.iataCode} · ${stop.timeZone}`,
  };
}

function flightHref(flightId: string, search: FlightSearchValues): string {
  const params = serializeFlightSearchValues(search);
  return `${ROUTES.flightDetails(flightId)}?${params.toString()}`;
}

function FlightOption({
  flight,
  search,
  selectedCabin,
  onSelect,
}: {
  flight: FlightSearchItem;
  search: FlightSearchValues;
  selectedCabin?: CabinType | "";
  onSelect: (cabin: CabinType) => void;
}) {
  return (
    <article className="flight-result">
      <div className="flight-result-main">
        <div className="flight-airline">
          {flight.airline.logoUrl ? (
            // External airline logos are supplied by the backend and may not be configured in next/image.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={flight.airline.logoUrl} alt="" className="flight-airline-logo" />
          ) : (
            <span className="flight-airline-monogram" aria-hidden="true">
              {flight.airline.iataCode}
            </span>
          )}
          <div>
            <p className="flight-airline-name">{flight.airline.name}</p>
            <p className="meta-text">{flight.airline.iataCode} {flight.number}</p>
          </div>
        </div>
        <FlightRoute
          departure={timeLabel(flight, "departure")}
          arrival={timeLabel(flight, "arrival")}
          duration={formatDuration(flight.departure.timestamp, flight.arrival.timestamp)}
        />
        <Link className="flight-details-link" href={flightHref(flight.id, search)}>
          Flight details
        </Link>
      </div>

      <div className="flight-cabin-options" aria-label="Available cabin options">
        {flight.cabins.map((cabin) => (
          <div className="flight-cabin-option" key={cabin.name}>
            <div className="flight-cabin-copy">
              <span className="flight-cabin-name">{cabin.name}</span>
              <span className="meta-text">
                {cabin.availableSeats} {cabin.availableSeats === 1 ? "seat" : "seats"} available
              </span>
            </div>
            <div className="flight-cabin-action">
              <span className="flight-fare tabular-val">{formatCents(cabin.totalFare)}</span>
              <span className="meta-text">for your party</span>
              <Button
                size="sm"
                variant={selectedCabin === cabin.name ? "primary" : "secondary"}
                onClick={() => onSelect(cabin.name)}
              >
                {selectedCabin === cabin.name ? "Selected" : "Select"}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </article>
  );
}

export function FlightResults({ results, search, error }: FlightResultsProps) {
  // FLT-11/FLT-12/GEN-05: selection and pagination are URL-driven; the backend remains authoritative for availability.
  const router = useRouter();
  const roundTrip = Boolean(search.returnDate);
  const selectingReturn = roundTrip && Boolean(search.selectedOutboundId);
  const flights = selectingReturn
    ? (results?.return?.items ?? [])
    : (results?.outbound.items ?? []);
  const pageInfo = selectingReturn ? results?.return : results?.outbound;

  const updateQuery = (updates: Record<string, string | undefined>) => {
    const params = serializeFlightSearchValues(search);
    for (const [key, value] of Object.entries(updates)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    if (!params.has("selectedOutboundId")) {
      params.delete("selectedOutboundPage");
    }
    router.push(`${ROUTES.flights}?${params.toString()}`);
  };

  const selectCabin = (flight: FlightSearchItem, cabin: CabinType) => {
    if (selectingReturn) {
      const params = new URLSearchParams({
        outboundFlightId: search.selectedOutboundId,
        outboundCabin: search.selectedOutboundCabin,
        returnFlightId: flight.id,
        returnCabin: cabin,
        adults: String(search.adults),
        children: String(search.children),
        infants: String(search.infants),
      });
      router.push(`${ROUTES.flightBook}?${params.toString()}`);
      return;
    }

    if (roundTrip) {
      updateQuery({
        selectedOutboundId: flight.id,
        selectedOutboundCabin: cabin,
        selectedOutboundPage: String(search.page),
        page: "1",
      });
      return;
    }

    const params = new URLSearchParams({
      outboundFlightId: flight.id,
      outboundCabin: cabin,
      adults: String(search.adults),
      children: String(search.children),
      infants: String(search.infants),
    });
    router.push(`${ROUTES.flightBook}?${params.toString()}`);
  };

  if (error) {
    return (
      <div className="flight-error-panel" role="alert">
        <Heading as="h2" scale="h3">Search unavailable</Heading>
        <p>{error}</p>
        <ButtonLink href={ROUTES.flights} variant="secondary">Try another search</ButtonLink>
      </div>
    );
  }

  if (!results) {
    return (
      <EmptyState
        className="flight-empty-state"
        title="Choose a route and travel date"
        description="Available scheduled flights and cabin fares will appear here."
      />
    );
  }

  if (selectingReturn) {
    const outbound = results.outbound.items.find(
      (item) => item.id === search.selectedOutboundId,
    );
    if (!outbound || !search.selectedOutboundCabin) {
      return (
        <div className="flight-error-panel" role="alert">
          <Heading as="h2" scale="h3">Choose an outbound flight again</Heading>
          <p>The selected outbound option is no longer in these search results.</p>
          <Button
            variant="secondary"
            onClick={() => updateQuery({
              selectedOutboundId: undefined,
              selectedOutboundCabin: undefined,
              page: String(search.selectedOutboundPage),
            })}
          >
            Back to outbound flights
          </Button>
        </div>
      );
    }

    const chosenCabin = outbound.cabins.find(
      (cabin) => cabin.name === search.selectedOutboundCabin,
    );

    return (
      <section className="flight-results-section" aria-labelledby="flight-results-heading">
        <div className="flight-results-heading">
          <div>
            <p className="eyebrow">Round trip · Leg 2 of 2</p>
            <Heading as="h2" id="flight-results-heading" scale="h3">Choose your return flight</Heading>
          </div>
          <Button
            variant="secondary"
            onClick={() => updateQuery({
              selectedOutboundId: undefined,
              selectedOutboundCabin: undefined,
              page: String(search.selectedOutboundPage),
            })}
          >
            Change outbound
          </Button>
        </div>
        <div className="flight-outbound-summary">
          <span>Outbound selected</span>
          <strong>{outbound.departure.iataCode} to {outbound.arrival.iataCode} · {outbound.airline.name} {outbound.number}</strong>
          <span>{search.selectedOutboundCabin} · {formatCents(chosenCabin?.totalFare)}</span>
        </div>
        {flights.length === 0 ? (
          <EmptyState
            className="flight-empty-state"
            title="No return flights found"
            description="Try another return date or choose a different outbound flight."
            action={
              <Button
                variant="secondary"
                onClick={() => updateQuery({
                  selectedOutboundId: undefined,
                  selectedOutboundCabin: undefined,
                  page: String(search.selectedOutboundPage),
                })}
              >
                Choose another outbound flight
              </Button>
            }
          />
        ) : (
          <div className="flight-results-list">
            {flights.map((flight) => (
              <FlightOption
                key={flight.id}
                flight={flight}
                search={search}
                onSelect={(cabin) => selectCabin(flight, cabin)}
              />
            ))}
          </div>
        )}
        {pageInfo && pageInfo.total > pageInfo.pageSize && (
          <Pagination
            page={pageInfo.page}
            pageSize={pageInfo.pageSize}
            totalItems={pageInfo.total}
            onPageChange={(page) => updateQuery({ page: String(page) })}
          />
        )}
      </section>
    );
  }

  return (
    <section className="flight-results-section" aria-labelledby="flight-results-heading">
      <div className="flight-results-heading">
        <div>
          <p className="eyebrow">{roundTrip ? "Round trip · Leg 1 of 2" : "Available flights"}</p>
          <Heading as="h2" id="flight-results-heading" scale="h3">
            {roundTrip ? "Choose your outbound flight" : "Flight results"}
          </Heading>
        </div>
        {results.outbound.total > 0 && (
          <p className="flight-result-count tabular-val">
            {results.outbound.total} {results.outbound.total === 1 ? "flight" : "flights"}
          </p>
        )}
      </div>

      {flights.length === 0 ? (
        <EmptyState
          className="flight-empty-state"
          title="No flights found"
          description="Try another date, route, or price range to see available scheduled flights."
          action={<ButtonLink href={ROUTES.flights} variant="secondary">Edit search</ButtonLink>}
        />
      ) : (
        <div className="flight-results-list">
          {flights.map((flight) => (
            <FlightOption
              key={flight.id}
              flight={flight}
              search={search}
              onSelect={(cabin) => selectCabin(flight, cabin)}
            />
          ))}
        </div>
      )}
      {pageInfo && pageInfo.total > pageInfo.pageSize && (
        <Pagination
          page={pageInfo.page}
          pageSize={pageInfo.pageSize}
          totalItems={pageInfo.total}
          onPageChange={(page) => updateQuery({ page: String(page) })}
        />
      )}
    </section>
  );
}
