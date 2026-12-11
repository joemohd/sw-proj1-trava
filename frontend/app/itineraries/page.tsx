import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import "@/styles/itineraries.css";
import { getCachedCities, getCachedCountries } from "@/components/itineraries/cached-reference";
import {
  buildCountryNames,
  describeApiError,
  formatCountries,
  formatDateWithYear,
  formatDayCount,
  parseOptionalInt,
} from "@/components/itineraries/itinerary-helpers";
import { ItineraryListSkeleton } from "@/components/itineraries/search/ItineraryListSkeleton";
import { ItineraryQuickLinks } from "@/components/itineraries/search/ItineraryQuickLinks";
import { ItinerarySearchForm } from "@/components/itineraries/search/ItinerarySearchForm";
import { ItineraryUrlPagination } from "@/components/itineraries/search/ItineraryUrlPagination";
import { PublicShell } from "@/components/layout/PublicShell";
import { SearchError, SearchResultsHeader, TripSearchHeader } from "@/components/search/SearchPresentation";
import { ButtonLink, Card, EmptyState } from "@/components/ui";
import {
  ITINERARY_MAX_DAYS,
  ITINERARY_SEARCH_MAX_LENGTH,
  searchPublicItineraries,
  type ItinerariesPage,
  type ItinerarySummary,
} from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { buildQueryHref, parsePositivePage, readQueryString } from "@/lib/query";

export const metadata: Metadata = {
  title: "Itineraries — Trava",
  description:
    "Browse day-by-day travel itineraries shared by Trava travelers, filter by country, city and trip length, and clone one to plan your own.",
};

type SearchParamValue = string | string[] | undefined;

interface ItinerariesSearchParams {
  q?: SearchParamValue;
  country?: SearchParamValue;
  cityId?: SearchParamValue;
  minDays?: SearchParamValue;
  maxDays?: SearchParamValue;
  page?: SearchParamValue;
}

interface ItinerariesPageProps {
  searchParams: Promise<ItinerariesSearchParams>;
}

interface ResultRowProps {
  itinerary: ItinerarySummary;
  countryNames: Map<string, string>;
}

function ResultRow({ itinerary, countryNames }: ResultRowProps) {
  const cities = itinerary.cities ?? [];
  let authorNode: ReactNode = <span>By a Trava traveler</span>;
  if (itinerary.author?.name) {
    authorNode = (
      <span>
        By{" "}
        <Link href={ROUTES.author(itinerary.author.id, "itineraries")} className="itn-link">
          {itinerary.author.name}
        </Link>
      </span>
    );
  }

  return (
    <li>
      <Card className="search-result-card itn-result-card itn-row-main" aria-labelledby={`itn-result-${itinerary.id}`}>
        <p className="itn-meta">
          <span className="itn-meta-strong">{formatCountries(itinerary.countries, countryNames)}</span>
          <span aria-hidden="true">·</span>
          <span>{formatDayCount(itinerary.dayCount)}</span>
          <span aria-hidden="true">·</span>
          <span>
            Starts <time dateTime={itinerary.startDate}>{formatDateWithYear(itinerary.startDate)}</time>
          </span>
        </p>
        <h3 className="itn-row-title" id={`itn-result-${itinerary.id}`}>
          <Link href={ROUTES.itinerary(itinerary.id)} className="itn-row-title-link">
            {itinerary.title}
          </Link>
        </h3>
        {cities.length > 0 && <p className="itn-row-cities">{cities.join(" · ")}</p>}
        <p className="itn-meta">
          {authorNode}
          <span aria-hidden="true">·</span>
          <span>
            Updated <time dateTime={itinerary.updatedAt}>{formatDateWithYear(itinerary.updatedAt)}</time>
          </span>
        </p>
      </Card>
    </li>
  );
}

async function ItineraryResults({ searchParams }: Pick<ItinerariesPageProps, "searchParams">) {
  const resolved = await searchParams;
  const q = readQueryString(resolved.q, ITINERARY_SEARCH_MAX_LENGTH);
  const countryRaw = readQueryString(resolved.country).toUpperCase();
  let country = "";
  if (/^[A-Z]{2}$/.test(countryRaw)) {
    country = countryRaw;
  }
  const cityRaw = readQueryString(resolved.cityId);
  let cityId = "";
  if (/^[a-f0-9]{24}$/i.test(cityRaw)) {
    cityId = cityRaw;
  }
  const minDays = parseOptionalInt(resolved.minDays, 1, ITINERARY_MAX_DAYS);
  const maxDays = parseOptionalInt(resolved.maxDays, 1, ITINERARY_MAX_DAYS);
  const page = parsePositivePage(resolved.page);

  const filters = {
    q: q || undefined,
    country: country || undefined,
    cityId: cityId || undefined,
    minDays,
    maxDays,
  };
  const hasFilters = Object.values(filters).some((value) => value !== undefined);
  const rangeInvalid = minDays !== undefined && maxDays !== undefined && minDays > maxDays;

  const [countries, cities] = await Promise.all([getCachedCountries(), getCachedCities()]);
  const countryNames = buildCountryNames(countries);

  let data: ItinerariesPage | null = null;
  let errorMessage: string | null = null;
  if (rangeInvalid) {
    errorMessage = "Minimum days cannot be more than maximum days.";
  } else {
    try {
      data = await searchPublicItineraries({ ...filters, page });
    } catch (err) {
      errorMessage = describeApiError(err, "We could not load itineraries right now.");
    }
  }

  let minDaysValue = "";
  if (minDays !== undefined) {
    minDaysValue = String(minDays);
  }
  let maxDaysValue = "";
  if (maxDays !== undefined) {
    maxDaysValue = String(maxDays);
  }
  const initialValues = {
    q,
    country,
    cityId,
    minDays: minDaysValue,
    maxDays: maxDaysValue,
  };
  let retryPage: number | undefined;
  if (page > 1) {
    retryPage = page;
  }
  const retryHref = buildQueryHref(ROUTES.itineraries, { ...filters, page: retryPage });

  let resultsContent: ReactNode;
  if (errorMessage || !data) {
    let errorActionHref = retryHref;
    let errorActionLabel = "Try again";
    if (rangeInvalid) {
      errorActionHref = ROUTES.itineraries;
      errorActionLabel = "Clear filters";
    }
    resultsContent = (
      <SearchError
        title="Unable to load itineraries"
        description={errorMessage ?? "Please try again in a moment."}
        action={
          <ButtonLink href={errorActionHref} variant="secondary">
            {errorActionLabel}
          </ButtonLink>
        }
      />
    );
  } else if (data.items.length === 0) {
    let emptyDescription = "Public itineraries shared by Trava travelers will appear here.";
    let emptyAction: ReactNode;
    if (hasFilters) {
      emptyDescription =
        "Try another keyword, a wider trip length, or clear the filters to see every public itinerary.";
      emptyAction = (
        <ButtonLink href={ROUTES.itineraries} variant="secondary" size="sm">
          Clear filters
        </ButtonLink>
      );
    }
    resultsContent = (
      <EmptyState
        className="search-results-empty"
        title="No itineraries found"
        description={emptyDescription}
        action={emptyAction}
      />
    );
  } else {
    let countLabel = `${data.total} itineraries`;
    if (data.total === 1) {
      countLabel = `${data.total} itinerary`;
    }
    resultsContent = (
      <section className="search-results-stack" aria-labelledby="itinerary-results-heading">
        <SearchResultsHeader
          id="itinerary-results-heading"
          title="Itinerary results"
          count={countLabel}
        />
        <ul className="search-results-list" aria-label="Itineraries">
          {data.items.map((itinerary) => (
            <ResultRow key={itinerary.id} itinerary={itinerary} countryNames={countryNames} />
          ))}
        </ul>
        {data.total > data.pageSize && (
          <ItineraryUrlPagination
            basePath={ROUTES.itineraries}
            preservedParams={filters}
            page={data.page}
            totalItems={data.total}
            pageSize={data.pageSize}
            ariaLabel="Itinerary results pagination"
          />
        )}
      </section>
    );
  }

  return (
    <>
      <ItinerarySearchForm
        key={JSON.stringify(initialValues)}
        initial={initialValues}
        countries={countries}
        cities={cities}
      />

      {resultsContent}
    </>
  );
}

export default function ItinerariesPage({ searchParams }: ItinerariesPageProps) {
  return (
    <PublicShell mainLabel="Public itineraries">
      <TripSearchHeader
        eyebrow="Itineraries"
        headingId="itineraries-heading"
        title="Trips planned day by day"
        description="Read how other travelers paced their days and budgets, then clone a plan to make it your own."
        action={<ItineraryQuickLinks />}
        bordered
      />

      <section className="itn-section">
        <div className="app-container">
          <Suspense fallback={<ItineraryListSkeleton count={5} cards />}>
            <ItineraryResults searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </PublicShell>
  );
}
