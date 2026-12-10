import type { Metadata } from "next";
import { Suspense } from "react";
import {
  ApiError,
  listAllAirports,
  MAX_PASSENGERS_PER_BOOKING,
  searchFlights,
} from "@/lib/api";
import type { AirportItem, SearchFlightsResponse } from "@/lib/api";
import { PublicShell } from "@/components/layout/PublicShell";
import { ButtonLink, EmptyState, Heading, SkeletonLine } from "@/components/ui";
import { ROUTES } from "@/lib/routes";
import { FlightResults } from "@/components/flights/FlightResults";
import { FlightSearchForm } from "@/components/flights/FlightSearchForm";
import {
  queryStringValue,
  readFlightSearchValues,
  type FlightSearchQuery,
} from "@/components/flights/flight-search-helpers";

export const metadata: Metadata = {
  title: "Search flights — Trava",
  description:
    "Compare scheduled flights, cabin fares, and airport-local departure times on Trava.",
};

interface FlightsPageProps {
  searchParams: Promise<FlightSearchQuery>;
}

function messageFrom(error: unknown, fallback: string): string {
  return error instanceof ApiError
    ? (error.messages[0] ?? fallback)
    : fallback;
}

function FlightSearchSkeleton() {
  return (
    <div className="app-container flights-page">
      <SkeletonLine variant="short" />
      <SkeletonLine variant="title" />
      <div className="flight-panel-skeleton" aria-hidden="true" />
      <div className="flight-panel-skeleton" aria-hidden="true" />
    </div>
  );
}

async function FlightSearchContent({ searchParams }: FlightsPageProps) {
  const query = await searchParams;
  const search = readFlightSearchValues(query);
  const [airportResult, searchResult] = await Promise.all([
    listAllAirports()
      .then((items) => ({ items, error: null as string | null }))
      .catch((error: unknown) => ({
        items: [] as AirportItem[],
        error: messageFrom(error, "Airport choices could not be loaded."),
      })),
    (async () => {
      if (!search.departureAirportId || !search.arrivalAirportId || !search.departureDate) {
        return { data: null as SearchFlightsResponse | null, error: null as string | null };
      }
      if (search.departureAirportId === search.arrivalAirportId) {
        return {
          data: null,
          error: "Choose different departure and arrival airports.",
        };
      }
      if (search.returnDate && search.returnDate < search.departureDate) {
        return {
          data: null,
          error: "The return date must be on or after the departure date.",
        };
      }
      try {
        const searchParams = {
          departureAirportId: search.departureAirportId,
          arrivalAirportId: search.arrivalAirportId,
          departureDate: search.departureDate,
          returnDate: search.returnDate || undefined,
          adults: search.adults,
          children: search.children,
          infants: search.infants,
          cabin: search.cabin || undefined,
          minPrice: search.minPrice,
          maxPrice: search.maxPrice,
          sortBy: search.sortBy,
          sortOrder: search.sortOrder,
        };
        const data = await searchFlights({
          ...searchParams,
          page: search.selectedOutboundId
            ? search.selectedOutboundPage
            : search.page,
        });
        if (data.return && search.selectedOutboundId) {
          const outbound = data.outbound.items.find(
            (flight) => flight.id === search.selectedOutboundId,
          );
          if (outbound) {
            const returnPages = await Promise.all(
              Array.from(
                { length: data.return.totalPages },
                (_, index) => searchFlights({ ...searchParams, page: index + 1 }),
              ),
            );
            const eligibleReturns = [
              ...returnPages.flatMap((page) => page.return?.items ?? []),
            ].filter(
              (flight) =>
                flight.departure.airportId === outbound.arrival.airportId &&
                flight.arrival.airportId === outbound.departure.airportId &&
                Date.parse(flight.departure.timestamp) >
                  Date.parse(outbound.arrival.timestamp),
            );
            const pageSize = data.return.pageSize;
            const start = (search.page - 1) * pageSize;
            return {
              data: {
                ...data,
                return: {
                  ...data.return,
                  items: eligibleReturns.slice(start, start + pageSize),
                  page: search.page,
                  total: eligibleReturns.length,
                  totalPages: Math.ceil(eligibleReturns.length / pageSize),
                },
              },
              error: null,
            };
          }
        }
        return { data, error: null };
      } catch (error) {
        return {
          data: null,
          error: messageFrom(error, "Flight results could not be loaded."),
        };
      }
    })(),
  ]);
  const airportError = airportResult.error;
  const invalidPassengerSearch =
    search.adults < 1 ||
    search.infants > search.adults ||
    search.adults + search.children + search.infants > MAX_PASSENGERS_PER_BOOKING;
  const resultError =
    searchResult.error ??
    (invalidPassengerSearch
      ? "Check passenger counts: include an adult, no more infants than adults, and no more than 9 travellers."
      : null);
  const selectedMode = queryStringValue(query.returnDate) ? "Round-trip" : "One-way";

  return (
    <div className="app-container flights-page">
      <header className="flights-page-header">
        <p className="eyebrow">Trava flight search</p>
        <Heading as="h1">Find a flight that fits your journey</Heading>
        <p className="flights-page-intro">
          Compare available cabins and fares with every schedule shown in its airport&apos;s local time.
        </p>
      </header>

      <FlightSearchForm
        airports={airportResult.items}
        airportError={airportError}
        initial={search}
      />

      {airportError && (
        <div className="flight-error-panel flight-airport-error" role="alert">
          <Heading as="h2" scale="h3">Airport list unavailable</Heading>
          <p>{airportError}</p>
          <ButtonLink href={ROUTES.flights} variant="secondary">Try again</ButtonLink>
        </div>
      )}

      <div className="flight-results-context">
        <span>{selectedMode}</span>
        {search.departureDate && <time dateTime={search.departureDate}>{search.departureDate}</time>}
      </div>
      <FlightResults results={searchResult.data} search={search} error={resultError} />
      {!search.departureAirportId && !search.arrivalAirportId && !search.departureDate && (
        <EmptyState
          className="flight-search-prompt"
          title="Start with a route and date"
          description="Select airports from the predefined airport list, then compare the available flights."
        />
      )}
    </div>
  );
}

export default function FlightsPage({ searchParams }: FlightsPageProps) {
  return (
    <PublicShell mainLabel="Search flights">
      <Suspense fallback={<FlightSearchSkeleton />}>
        <FlightSearchContent searchParams={searchParams} />
      </Suspense>
    </PublicShell>
  );
}
