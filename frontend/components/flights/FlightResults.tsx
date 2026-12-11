"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SearchError, SearchResultsHeader } from "@/components/search/SearchPresentation";
import type {
  CabinType,
  FlightSearchItem,
  SearchFlightsResponse,
} from "@/lib/api";
import {
  Button,
  ButtonLink,
  Card,
  EmptyState,
  FlightRoute,
  Heading,
  Pagination,
} from "@/components/ui";
import { formatCents, formatDuration, formatShortDateUtc, parseLocalTime } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import {
  serializeFlightSearchValues,
  type FlightSearchValues,
} from "./flight-search-helpers";

interface FlightResultsProps {
  results: SearchFlightsResponse | null;
  search: FlightSearchValues;
  error?: string | null;
  browsing?: boolean;
}

function timeLabel(flight: FlightSearchItem, leg: "departure" | "arrival") {
  const stop = flight[leg];
  const { date, time } = parseLocalTime(stop.localTime);
  return {
    time,
    label: `${stop.iataCode} · ${formatShortDateUtc(date)} · ${stop.timeZone}`,
  };
}

function flightHref(flightId: string, search: FlightSearchValues): string {
  const params = serializeFlightSearchValues(search);
  return `${ROUTES.flightDetails(flightId)}?${params.toString()}`;
}

interface FlightOptionProps {
  flight: FlightSearchItem;
  search: FlightSearchValues;
  onSelect: (cabin: CabinType) => void;
}

function FlightOption({
  flight,
  search,
  onSelect,
}: FlightOptionProps) {
  let airlineBadge: ReactNode;
  if (flight.airline.logoUrl) {
    airlineBadge = (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={flight.airline.logoUrl} alt="" className="flight-airline-logo" />
    );
  } else {
    airlineBadge = (
      <span className="flight-airline-monogram" aria-hidden="true">
        {flight.airline.iataCode}
      </span>
    );
  }

  return (
    <Card className="search-result-card flight-result">
      <header className="flight-result-header">
        <div className="flight-airline">
          {airlineBadge}
          <div>
            <Heading as="h3" scale="h3" className="flight-airline-name">{flight.airline.name}</Heading>
            <p className="meta-text">{flight.airline.iataCode} {flight.number}</p>
          </div>
        </div>
        <Link className="flight-details-link" href={flightHref(flight.id, search)}>
          Flight details
          <span className="sr-only"> for {flight.airline.iataCode} {flight.number}</span>
        </Link>
      </header>

      <FlightRoute
        className="flight-result-route"
        departure={timeLabel(flight, "departure")}
        arrival={timeLabel(flight, "arrival")}
        duration={formatDuration(flight.departure.timestamp, flight.arrival.timestamp)}
      />

      <div className="flight-cabin-options" role="group" aria-label="Available cabin options">
        {flight.cabins.map((cabin) => {
          let seatNoun = "seats";
          if (cabin.availableSeats === 1) {
            seatNoun = "seat";
          }
          return (
            <div className="flight-cabin-option" key={cabin.name}>
              <div className="flight-cabin-copy">
                <span className="flight-cabin-name">{cabin.name}</span>
                <span className="meta-text">
                  {cabin.availableSeats} {seatNoun} available
                </span>
              </div>
              <div className="flight-cabin-action">
                <span className="search-result-price">{formatCents(cabin.totalFare)}</span>
                <span className="meta-text">for your party</span>
                <Button
                  size="sm"
                  variant="secondary"
                  className="flight-select-cabin"
                  aria-label={`Select ${cabin.name} on ${flight.airline.iataCode} ${flight.number}`}
                  onClick={() => onSelect(cabin.name)}
                >
                  Select
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export function FlightResults({ results, search, error, browsing = false }: FlightResultsProps) {
  const router = useRouter();
  const roundTrip = Boolean(search.returnDate);
  const selectingReturn = roundTrip && Boolean(search.selectedOutboundId);
  let flights: FlightSearchItem[] = results?.outbound.items ?? [];
  if (selectingReturn) {
    flights = results?.return?.items ?? [];
  }
  let pageInfo: SearchFlightsResponse["return"] | undefined = results?.outbound;
  if (selectingReturn) {
    pageInfo = results?.return;
  }

  const updateQuery = (updates: Record<string, string | undefined>) => {
    const params = serializeFlightSearchValues(search);
    for (const [key, value] of Object.entries(updates)) {
      if (value) {
        params.set(key, value);
      }
      else {
        params.delete(key);
      }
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
      <SearchError
        title="We couldn’t load flights"
        description={error}
        action={<ButtonLink href={ROUTES.flights} variant="secondary">Try another search</ButtonLink>}
      />
    );
  }

  if (!results) {
    return (
      <EmptyState
        className="search-results-empty"
        title="Choose a route and travel date"
        description="Available scheduled flights and cabin fares will appear here."
      />
    );
  }

  let outbound: FlightSearchItem | undefined;
  if (selectingReturn) {
    outbound = results.outbound.items.find((item) => item.id === search.selectedOutboundId);
  }
  const changeOutbound = () => updateQuery({
    selectedOutboundId: undefined,
    selectedOutboundCabin: undefined,
    page: String(search.selectedOutboundPage),
  });

  if (selectingReturn && (!outbound || !search.selectedOutboundCabin)) {
    return (
      <SearchError
        title="Choose an outbound flight again"
        description="The selected outbound option is no longer in these search results."
        action={<Button variant="secondary" onClick={changeOutbound}>Back to outbound flights</Button>}
      />
    );
  }

  const chosenCabin = outbound?.cabins.find((cabin) => cabin.name === search.selectedOutboundCabin);
  let title = "Flight results";
  if (selectingReturn) {
    title = "Choose your return flight";
  } else if (roundTrip) {
    title = "Choose your outbound flight";
  } else if (browsing) {
    title = "Upcoming flights";
  }

  let description = "One-way";
  if (roundTrip) {
    let legNumber = 1;
    if (selectingReturn) {
      legNumber = 2;
    }
    description = `Round trip · Leg ${legNumber} of 2`;
  } else if (browsing) {
    description = "Departing in the next 30 days";
  }

  const total = pageInfo?.total ?? 0;
  let flightNoun = "flights";
  if (total === 1) {
    flightNoun = "flight";
  }
  const countLabel = `${total} ${flightNoun}`;

  let resultsContent: ReactNode;
  if (flights.length === 0) {
    let emptyTitle = "No flights found";
    if (selectingReturn) {
      emptyTitle = "No return flights found";
    } else if (browsing) {
      emptyTitle = "No upcoming flights match";
    }

    let emptyDescription = "Try another date, route, or price range to see available scheduled flights.";
    if (selectingReturn) {
      emptyDescription = "Try another return date or choose a different outbound flight.";
    }

    let emptyAction: ReactNode = (
      <ButtonLink href="#flight-search" variant="secondary">Edit search</ButtonLink>
    );
    if (selectingReturn) {
      emptyAction = (
        <Button variant="secondary" onClick={changeOutbound}>Choose another outbound flight</Button>
      );
    }

    resultsContent = (
      <EmptyState
        className="search-results-empty"
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  } else {
    resultsContent = (
      <ol className="search-results-list" aria-label="Flights">
        {flights.map((flight) => (
          <li key={flight.id}>
            <FlightOption flight={flight} search={search} onSelect={(cabin) => selectCabin(flight, cabin)} />
          </li>
        ))}
      </ol>
    );
  }

  return (
    <section className="search-results-stack" aria-labelledby="flight-results-heading">
      <SearchResultsHeader
        id="flight-results-heading"
        title={title}
        description={description}
        count={countLabel}
        action={outbound && (
          <Button variant="secondary" onClick={changeOutbound}>Change outbound</Button>
        )}
      />
      {outbound && (
        <div className="flight-outbound-summary">
          <span>Outbound selected</span>
          <strong>{outbound.departure.iataCode} to {outbound.arrival.iataCode} · {outbound.airline.name} {outbound.number}</strong>
          <span>{search.selectedOutboundCabin} · {formatCents(chosenCabin?.totalFare)}</span>
        </div>
      )}

      {resultsContent}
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
