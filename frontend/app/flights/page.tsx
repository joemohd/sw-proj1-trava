import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  ApiError,
  listUpcomingFlights,
  MAX_PASSENGERS_PER_BOOKING,
  searchFlights,
} from "@/lib/api";
import type { AirportItem } from "@/lib/api";
import { getCachedAirports } from "@/lib/flights/server-data";
import { PublicShell } from "@/components/layout/PublicShell";
import { ButtonLink, Card, SkeletonBlock, SkeletonLine } from "@/components/ui";
import { ROUTES } from "@/lib/routes";
import { SearchError, TripSearchHeader } from "@/components/search/SearchPresentation";
import { FlightFilters } from "@/components/flights/FlightFilters";
import { FlightResults } from "@/components/flights/FlightResults";
import { FlightSearchForm } from "@/components/flights/FlightSearchForm";
import {
  readFlightSearchValues,
  serializeFlightSearchValues,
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
  if (error instanceof ApiError) {
    return error.messages[0] ?? fallback;
  }
  return fallback;
}

function FlightSearchSkeleton() {
  return (
    <div className="app-container refine-results-layout trip-results-layout">
      <div className="refine-results-aside" />
      <div className="refine-results-main search-results-list" role="status" aria-busy="true" aria-label="Loading flights">
        {[0, 1].map((index) => (
          <Card as="div" key={index} className="search-result-card flight-result">
            <SkeletonLine variant="title" />
            <SkeletonBlock className="flight-result-skeleton-block" />
          </Card>
        ))}
      </div>
    </div>
  );
}

async function FlightSearchContent({ searchParams }: FlightsPageProps) {
  const query = await searchParams;
  await connection();
  const search = readFlightSearchValues(query);
  const browsing = !search.departureAirportId || !search.arrivalAirportId || !search.departureDate;
  const invalidPassengerSearch = search.infants > search.adults ||
    search.adults + search.children + search.infants > MAX_PASSENGERS_PER_BOOKING;
  const searchKey = serializeFlightSearchValues(search).toString();
  const { departureAirportId, arrivalAirportId, departureDate, returnDate, adults, children, infants, cabin } = search;
  const formKey = JSON.stringify([departureAirportId, arrivalAirportId, departureDate, returnDate, adults, children, infants, cabin]);
  let priceError: string | undefined;
  if (search.minPrice !== undefined && search.maxPrice !== undefined && search.minPrice > search.maxPrice) {
    priceError = "The maximum must be at least the minimum.";
  }
  const [airportResult, searchResult] = await Promise.all([
    getCachedAirports()
      .then((items) => ({ items, error: null as string | null }))
      .catch((error: unknown) => ({
        items: [] as AirportItem[],
        error: messageFrom(error, "Airport choices could not be loaded."),
      })),
    (async () => {
      if (priceError) {
        return { data: null, error: priceError };
      }
      if (invalidPassengerSearch) {
        return { data: null, error: "Check the number of travelers before searching." };
      }
      if (browsing) {
        try {
          const { adults, children, infants, cabin, minPrice, maxPrice, sortBy, sortOrder, page } = search;
          const data = await listUpcomingFlights({
            adults, children, infants, cabin: cabin || undefined, minPrice, maxPrice, sortBy, sortOrder, page,
          });
          return { data, error: null };
        } catch (error) {
          return { data: null, error: messageFrom(error, "Upcoming flights could not be loaded.") };
        }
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
        let pageToFetch = search.page;
        if (search.selectedOutboundId) {
          pageToFetch = search.selectedOutboundPage;
        }
        const data = await searchFlights({
          ...searchParams,
          page: pageToFetch,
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
  let resultsSearch = search;
  if (browsing) {
    resultsSearch = { ...search, returnDate: "", selectedOutboundId: "", selectedOutboundCabin: "" };
  }
  return (
    <>
      <div className="trip-search-band">
        <div className="app-container">
          <div className="trip-search-card">
            <FlightSearchForm key={formKey} airports={airportResult.items} initial={search} />
          </div>
        </div>
      </div>

      <div className="app-container refine-results-layout trip-results-layout">
        <aside className="refine-results-aside" aria-label="Filters and sorting">
          <FlightFilters key={searchKey} search={search} initialPriceError={priceError} />
        </aside>
        <section className="refine-results-main search-results-main search-results-stack" aria-label="Search results">
          {airportError && (
            <SearchError
              title="Airport list unavailable"
              description={airportError}
              action={<ButtonLink href={ROUTES.flights} variant="secondary">Try again</ButtonLink>}
            />
          )}
          <FlightResults
            results={searchResult.data}
            search={resultsSearch}
            browsing={browsing}
            error={searchResult.error}
          />
        </section>
      </div>
    </>
  );
}

export default function FlightsPage({ searchParams }: FlightsPageProps) {
  return (
    <PublicShell mainLabel="Search flights">
      <TripSearchHeader
        title="Search flights"
        description="Compare cabin fares and schedules, with times shown in each airport’s local time."
      />
      <Suspense fallback={<FlightSearchSkeleton />}>
        <FlightSearchContent searchParams={searchParams} />
      </Suspense>
    </PublicShell>
  );
}
