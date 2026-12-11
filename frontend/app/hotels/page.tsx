import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import "@/styles/hotels.css";
import { SearchError, SearchResultsHeader, TripSearchHeader } from "@/components/search/SearchPresentation";
import { HotelFilters } from "@/components/hotels/HotelFilters";
import { HotelResultCard } from "@/components/hotels/HotelResultCard";
import { HotelResultsPagination } from "@/components/hotels/HotelResultsPagination";
import { HotelResultsSkeleton } from "@/components/hotels/HotelResultsSkeleton";
import { HotelSearchForm } from "@/components/hotels/HotelSearchForm";
import { PublicShell } from "@/components/layout/PublicShell";
import {
  ButtonLink,
  CalendarIcon,
  EmptyState,
} from "@/components/ui";
import {
  ApiError,
  searchHotels,
  type HotelCity,
  type SearchHotelsResponse,
} from "@/lib/api";
import { formatShortDateUtc } from "@/lib/format";
import {
  buildHotelSearchHref,
  checkCriteria,
  destinationLabel,
  hasActiveFilters,
  HOTEL_PAGE_SIZE,
  isSearchable,
  parseHotelSearchParams,
  withoutFilters,
  type HotelSearchCriteria,
} from "@/lib/hotels/search-params";
import { getCachedCities } from "@/lib/hotels/server-data";
import { resolveDestination, todayIsoUtc } from "@/lib/hotels/stay";

export const metadata: Metadata = {
  title: "Hotels — Trava",
  description:
    "Search hotels by city or country, compare nightly prices and guest ratings, and hold rooms for your dates.",
};

interface HotelsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function resolveSearchDestination(criteria: HotelSearchCriteria) {
  if (criteria.city || criteria.country) {
    return {
      city: criteria.city || undefined,
      country: criteria.country || undefined,
    };
  }
  if (!criteria.q) return {};
  const cities = await getCachedCities().catch(() => [] as HotelCity[]);
  return resolveDestination(criteria.q, cities);
}

function stayOf(criteria: HotelSearchCriteria) {
  return {
    checkIn: criteria.checkIn,
    checkOut: criteria.checkOut,
    guests: criteria.guests,
    rooms: criteria.rooms > 1 ? criteria.rooms : undefined,
  };
}

function ResultsSummary({
  criteria,
  total,
}: {
  criteria: HotelSearchCriteria;
  total: number;
}) {
  const place = destinationLabel(criteria);
  const stays = `${total} ${total === 1 ? "stay" : "stays"}`;
  const guests = `${criteria.guests} ${criteria.guests === 1 ? "guest" : "guests"}`;
  const rooms = `${criteria.rooms} ${criteria.rooms === 1 ? "room" : "rooms"}`;
  return (
    <SearchResultsHeader
      id="hotel-results-heading"
      title={place ? `Stays in ${place}` : "Hotel results"}
      count={stays}
      description={`${formatShortDateUtc(criteria.checkIn)} – ${formatShortDateUtc(criteria.checkOut)} · ${guests} · ${rooms}`}
    />
  );
}

/** Dynamic SSR: one uncached search per request (HTL-11, HTL-12, milestone-2). */
async function HotelResults({ criteria }: { criteria: HotelSearchCriteria }) {
  const problems = checkCriteria(criteria);

  if (problems.needsDates) {
    return (
      <EmptyState
        className="search-results-empty"
        mark={<CalendarIcon size={22} />}
        title="Choose your dates"
        description="Add check-in and check-out dates above to see which hotels have free rooms and what your stay costs."
      />
    );
  }

  if (!isSearchable(problems)) {
    return (
      <EmptyState
        className="search-results-empty"
        title="Check your search"
        description="Fix the highlighted fields to see results."
      />
    );
  }

  let data: SearchHotelsResponse | null = null;
  let errorMessage: string | null = null;
  try {
    const destination = await resolveSearchDestination(criteria);
    const [sortBy, sortOrder] = criteria.sort
      ? (criteria.sort.split("-") as ["price" | "rating", "asc" | "desc"])
      : [undefined, undefined];
    data = await searchHotels({
      ...destination,
      checkIn: criteria.checkIn,
      checkOut: criteria.checkOut,
      guests: criteria.guests,
      rooms: criteria.rooms,
      minPrice: criteria.minPrice,
      maxPrice: criteria.maxPrice,
      minRating: criteria.minRating,
      sortBy,
      sortOrder,
      page: criteria.page,
      limit: HOTEL_PAGE_SIZE,
    });
  } catch (error) {
    errorMessage =
      error instanceof ApiError && error.status < 500
        ? (error.messages[0] ?? null)
        : null;
  }

  if (!data) {
    return (
      <SearchError
        title="We couldn’t load hotels"
        description={errorMessage ?? "Something went wrong. Please try again in a moment."}
        action={<ButtonLink href={buildHotelSearchHref(criteria)} variant="secondary">Try again</ButtonLink>}
      />
    );
  }

  if (data.items.length === 0) {
    const filtered = hasActiveFilters(criteria);
    return (
      <EmptyState
        className="search-results-empty"
        title={criteria.page > 1 ? "No more stays on this page" : "No stays match your search"}
        description={
          filtered
            ? "Try widening the price range, lowering the rating, or changing your dates."
            : "Try different dates, fewer rooms, or a nearby city."
        }
        action={
          <div className="hotel-empty-actions">
            {filtered && (
              <ButtonLink href={buildHotelSearchHref(withoutFilters(criteria))} variant="secondary" size="sm">
                Clear filters
              </ButtonLink>
            )}
            <ButtonLink href="#hotel-search" variant="ghost" size="sm">
              Adjust dates
            </ButtonLink>
          </div>
        }
      />
    );
  }

  const stay = { ...stayOf(criteria), search: buildHotelSearchHref(criteria).split("?")[1] };
  return (
    <section className="search-results-stack" aria-labelledby="hotel-results-heading">
      <ResultsSummary criteria={criteria} total={data.total} />
      <ol className="search-results-list" aria-label="Hotels">
        {data.items.map((hotel) => (
          <li key={hotel.id}>
            <HotelResultCard hotel={hotel} stay={stay} headingLevel="h3" />
          </li>
        ))}
      </ol>
      <p className="hotel-results-note">
        Prices and free rooms are indicative. Rooms are only guaranteed once you
        reserve them, which holds them for 10 minutes while you pay.
      </p>
      {data.total > HOTEL_PAGE_SIZE && (
        <HotelResultsPagination criteria={criteria} totalItems={data.total} />
      )}
    </section>
  );
}

/** Reads searchParams inside <Suspense> as cacheComponents requires. */
async function HotelSearchSection({ searchParams }: HotelsPageProps) {
  const requested = parseHotelSearchParams(await searchParams);
  // Date validation reads "today", which must be request time. With
  // partialPrefetching, searchParams alone doesn't mark that, so opt in
  // explicitly (next/dist/docs/messages/next-prerender-runtime-current-time.md).
  await connection();
  const browsing = !requested.checkIn && !requested.checkOut;
  const tomorrow = new Date();
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const checkIn = todayIsoUtc(tomorrow);
  const checkOut = new Date(tomorrow);
  checkOut.setUTCDate(checkOut.getUTCDate() + 2);
  const criteria = browsing
    ? { ...requested, checkIn, checkOut: todayIsoUtc(checkOut) }
    : requested;
  const cities = await getCachedCities().catch(() => []);
  const destinationNames = [...new Set(cities.flatMap((city) => [city.name, city.countryName]))];
  const problems = checkCriteria(criteria);
  const formKey = buildHotelSearchHref(criteria);

  return (
    <>
      <div className="trip-search-band">
        <div className="app-container">
          <div className="trip-search-card">
            <HotelSearchForm
              key={buildHotelSearchHref(withoutFilters(criteria))}
              criteria={criteria}
              initialErrors={problems.stay}
              destinationNames={destinationNames}
            />
          </div>
        </div>
      </div>

      <div className="app-container refine-results-layout trip-results-layout">
        <aside className="refine-results-aside" aria-label="Filters and sorting">
          <HotelFilters key={formKey} criteria={criteria} initialPriceError={problems.price} />
        </aside>
        <section className="refine-results-main search-results-main search-results-stack" aria-label="Search results">
          {browsing && (
            <p className="meta-text m-0">Browsing a two-night stay starting {formatShortDateUtc(criteria.checkIn)}. Change the dates to check another stay.</p>
          )}
          <Suspense key={formKey} fallback={<HotelResultsSkeleton />}>
            <HotelResults criteria={criteria} />
          </Suspense>
        </section>
      </div>
    </>
  );
}

export default function HotelsPage({ searchParams }: HotelsPageProps) {
  return (
    <PublicShell mainLabel="Hotel search">
      <TripSearchHeader
        title="Search hotels"
        description="Browse by city or country and compare nightly rates and total stay prices for your dates."
      />

      <Suspense fallback={<HotelSearchFallback />}>
        <HotelSearchSection searchParams={searchParams} />
      </Suspense>
    </PublicShell>
  );
}

function HotelSearchFallback() {
  return (
    <div className="app-container refine-results-layout trip-results-layout">
      <div className="refine-results-aside" />
      <div className="refine-results-main search-results-main search-results-stack">
        <HotelResultsSkeleton />
      </div>
    </div>
  );
}
