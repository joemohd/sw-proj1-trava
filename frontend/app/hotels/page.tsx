import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { Suspense } from "react";
import "@/styles/hotels.css";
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
  Eyebrow,
  Heading,
  Prose,
} from "@/components/ui";
import {
  ApiError,
  listCities,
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
import { resolveDestination } from "@/lib/hotels/stay";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Hotels — Trava",
  description:
    "Search hotels by city or country, compare nightly prices and guest ratings, and hold rooms for your dates.",
};

interface HotelsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Cities change rarely, so the list used to resolve a free-text destination is
 * cached ('use cache', hours). Failures throw and are not cached.
 */
async function getCachedCities(): Promise<HotelCity[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("hotel-cities");
  return listCities();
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
    <div className="hotel-results-summary">
      <p role="status" className="hotel-results-count">
        {stays}
        {place ? ` in ${place}` : ""}
      </p>
      <p className="hotel-results-meta">
        {formatShortDateUtc(criteria.checkIn)} – {formatShortDateUtc(criteria.checkOut)} ·{" "}
        {guests} · {rooms}
      </p>
    </div>
  );
}

/** Dynamic SSR: one uncached search per request (HTL-11, HTL-12, milestone-2). */
async function HotelResults({ criteria }: { criteria: HotelSearchCriteria }) {
  const problems = checkCriteria(criteria);

  if (problems.needsDates) {
    return (
      <EmptyState
        className="hotel-results-empty"
        mark={<CalendarIcon size={22} />}
        title="Choose your dates"
        description="Add check-in and check-out dates above to see which hotels have free rooms and what your stay costs."
      />
    );
  }

  if (!isSearchable(problems)) {
    return (
      <EmptyState
        className="hotel-results-empty"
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
      <div className="hotel-error-panel" role="alert">
        <h2 className="hotel-error-title">We couldn&apos;t load hotels</h2>
        <p className="hotel-error-copy">
          {errorMessage ?? "Something went wrong on our side. Please try again in a moment."}
        </p>
        <ButtonLink href={buildHotelSearchHref(criteria)} variant="secondary" size="sm">
          Try again
        </ButtonLink>
      </div>
    );
  }

  if (data.items.length === 0) {
    const filtered = hasActiveFilters(criteria);
    return (
      <EmptyState
        className="hotel-results-empty"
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

  const stay = stayOf(criteria);
  return (
    <>
      <ResultsSummary criteria={criteria} total={data.total} />
      <ol className="hotel-results-list" aria-label="Hotels">
        {data.items.map((hotel) => (
          <li key={hotel.id}>
            <HotelResultCard hotel={hotel} stay={stay} />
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
    </>
  );
}

/** Reads searchParams inside <Suspense> as cacheComponents requires. */
async function HotelSearchSection({ searchParams }: HotelsPageProps) {
  const criteria = parseHotelSearchParams(await searchParams);
  // Date validation reads "today", which must be request time. With
  // partialPrefetching, searchParams alone doesn't mark that, so opt in
  // explicitly (next/dist/docs/messages/next-prerender-runtime-current-time.md).
  await connection();
  const problems = checkCriteria(criteria);
  const formKey = buildHotelSearchHref(criteria);

  return (
    <>
      <div className="hotel-search-band">
        <div className="app-container">
          <HotelSearchForm key={formKey} criteria={criteria} initialErrors={problems.stay} />
        </div>
      </div>

      <div className="app-container hotel-results-layout">
        <aside className="hotel-results-aside" aria-label="Filters and sorting">
          <HotelFilters key={formKey} criteria={criteria} initialPriceError={problems.price} />
        </aside>
        <section className="hotel-results-main" aria-label="Search results">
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
    <PublicShell mainLabel="Hotel search" activeHref={ROUTES.hotels}>
      <section className="hotel-page-header" aria-labelledby="hotels-heading">
        <div className="app-container hotel-header-copy">
          <Eyebrow>Hotels</Eyebrow>
          <Heading as="h1" id="hotels-heading">
            Somewhere to stay
          </Heading>
          <Prose variant="lead" className="m-0">
            Search by city or country, compare what a night costs, and reserve
            the rooms that fit your party.
          </Prose>
        </div>
      </section>

      <Suspense fallback={<HotelSearchFallback />}>
        <HotelSearchSection searchParams={searchParams} />
      </Suspense>
    </PublicShell>
  );
}

function HotelSearchFallback() {
  return (
    <div className="app-container hotel-results-layout">
      <div className="hotel-results-aside" />
      <div className="hotel-results-main">
        <HotelResultsSkeleton />
      </div>
    </div>
  );
}
