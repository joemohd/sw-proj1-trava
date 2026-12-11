"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { HotelResultCardLayout } from "@/components/hotels/HotelResultCard";
import { SearchError, SearchResultsHeader } from "@/components/search/SearchPresentation";
import type {
  FlightSearchItem,
  SearchFlightsResponse,
} from "@/lib/api";
import {
  Button,
  ButtonLink,
  EmptyState,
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

function flightHref(flightId: string, search: FlightSearchValues): string {
  const params = serializeFlightSearchValues(search);
  return `${ROUTES.flightDetails(flightId)}?${params.toString()}`;
}

interface FlightOptionProps {
  flight: FlightSearchItem;
  search: FlightSearchValues;
}

function FlightOption({
  flight,
  search,
}: FlightOptionProps) {
  const departure = parseLocalTime(flight.departure.localTime);
  const arrival = parseLocalTime(flight.arrival.localTime);
  let arrivalDate: string | undefined;
  if (arrival.date && arrival.date !== departure.date) {
    arrivalDate = formatShortDateUtc(arrival.date);
  }

  return (
    <HotelResultCardLayout
      href={flightHref(flight.id, search)}
      title={flight.airline.name}
      headingLevel="h3"
      linkContext={`flight ${flight.airline.iataCode} ${flight.number} from ${flight.departure.iataCode} to ${flight.arrival.iataCode}`}
      imageUrl={flight.airline.logoUrl}
      placeholder={flight.airline.iataCode}
      summary={
        <p className="flight-result-times tabular-val">
          <span>{flight.departure.iataCode} <strong>{departure.time}</strong></span>
          <span aria-hidden="true">→</span>
          <span><span className="sr-only">to </span>{flight.arrival.iataCode} <strong>{arrival.time}</strong></span>
        </p>
      }
      meta={
        <p className="meta-text">
          {formatShortDateUtc(departure.date)} · {formatDuration(flight.departure.timestamp, flight.arrival.timestamp)}
          {arrivalDate && <span> · Arrives {arrivalDate}</span>}
        </p>
      }
      fare={
        <>
          <span className="search-result-price">From {formatCents(flight.lowestTotalFare)}</span>
          <span className="meta-text">for your party</span>
        </>
      }
    />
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
            <FlightOption flight={flight} search={search} />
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
