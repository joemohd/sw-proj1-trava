import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import "@/styles/itineraries.css";
import { getCachedCities, getCachedCountries } from "@/components/itineraries/cached-reference";
import {
  buildCountryNames,
  buildItineraryQueryHref,
  describeApiError,
  formatCountries,
  formatDateWithYear,
  formatDayCount,
  parseOptionalInt,
  parsePageParam,
  readQueryValue,
} from "@/components/itineraries/itinerary-helpers";
import { ItineraryListSkeleton } from "@/components/itineraries/search/ItineraryListSkeleton";
import { ItineraryQuickLinks } from "@/components/itineraries/search/ItineraryQuickLinks";
import { ItinerarySearchForm } from "@/components/itineraries/search/ItinerarySearchForm";
import { ItineraryUrlPagination } from "@/components/itineraries/search/ItineraryUrlPagination";
import { PublicShell } from "@/components/layout/PublicShell";
import { ButtonLink, EmptyState, Eyebrow, Heading, Prose } from "@/components/ui";
import {
  ITINERARY_MAX_DAYS,
  ITINERARY_SEARCH_MAX_LENGTH,
  searchPublicItineraries,
  type ItinerariesPage,
  type ItinerarySummary,
} from "@/lib/api";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Itineraries — Trava",
  description:
    "Browse day-by-day travel itineraries shared by Trava travelers, filter by country, city and trip length, and clone one to plan your own.",
};

type SearchParamValue = string | string[] | undefined;

interface ItinerariesPageProps {
  searchParams: Promise<{
    q?: SearchParamValue;
    country?: SearchParamValue;
    cityId?: SearchParamValue;
    minDays?: SearchParamValue;
    maxDays?: SearchParamValue;
    page?: SearchParamValue;
  }>;
}

function ResultRow({
  itinerary,
  countryNames,
}: {
  itinerary: ItinerarySummary;
  countryNames: Map<string, string>;
}) {
  const cities = itinerary.cities ?? [];

  return (
    <li className="itn-row">
      <article className="itn-row-main" aria-labelledby={`itn-result-${itinerary.id}`}>
        <p className="itn-meta">
          <span className="itn-meta-strong">{formatCountries(itinerary.countries, countryNames)}</span>
          <span aria-hidden="true">·</span>
          <span>{formatDayCount(itinerary.dayCount)}</span>
          <span aria-hidden="true">·</span>
          <span>
            Starts <time dateTime={itinerary.startDate}>{formatDateWithYear(itinerary.startDate)}</time>
          </span>
        </p>
        <h2 className="itn-row-title" id={`itn-result-${itinerary.id}`}>
          <Link href={ROUTES.itinerary(itinerary.id)} className="itn-row-title-link">
            {itinerary.title}
          </Link>
        </h2>
        {cities.length > 0 && <p className="itn-row-cities">{cities.join(" · ")}</p>}
        <p className="itn-meta">
          {itinerary.author?.name ? (
            <span>
              By{" "}
              <Link href={ROUTES.author(itinerary.author.id)} className="itn-link">
                {itinerary.author.name}
              </Link>
            </span>
          ) : (
            <span>By a Trava traveler</span>
          )}
          <span aria-hidden="true">·</span>
          <span>
            Updated <time dateTime={itinerary.updatedAt}>{formatDateWithYear(itinerary.updatedAt)}</time>
          </span>
        </p>
      </article>
    </li>
  );
}

/**
 * Dynamic SSR results reading `searchParams` inside `<Suspense>` (ITN-20, ITN-21, GEN-05).
 */
async function ItineraryResults({ searchParams }: Pick<ItinerariesPageProps, "searchParams">) {
  const resolved = await searchParams;
  const q = readQueryValue(resolved.q, ITINERARY_SEARCH_MAX_LENGTH);
  const countryRaw = readQueryValue(resolved.country).toUpperCase();
  const country = /^[A-Z]{2}$/.test(countryRaw) ? countryRaw : "";
  const cityRaw = readQueryValue(resolved.cityId);
  const cityId = /^[a-f0-9]{24}$/i.test(cityRaw) ? cityRaw : "";
  const minDays = parseOptionalInt(resolved.minDays, 1, ITINERARY_MAX_DAYS);
  const maxDays = parseOptionalInt(resolved.maxDays, 1, ITINERARY_MAX_DAYS);
  const page = parsePageParam(resolved.page);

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

  const initialValues = {
    q,
    country,
    cityId,
    minDays: minDays !== undefined ? String(minDays) : "",
    maxDays: maxDays !== undefined ? String(maxDays) : "",
  };
  const retryHref = buildItineraryQueryHref(ROUTES.itineraries, { ...filters, page: page > 1 ? page : undefined });

  return (
    <>
      <ItinerarySearchForm
        key={JSON.stringify(initialValues)}
        initial={initialValues}
        countries={countries}
        cities={cities}
      />

      {errorMessage || !data ? (
        <div className="itn-state-panel" role="alert">
          <EmptyState
            mark="!"
            title="Unable to load itineraries"
            description={errorMessage ?? "Please try again in a moment."}
            action={
              <ButtonLink href={rangeInvalid ? ROUTES.itineraries : retryHref} variant="secondary" size="sm">
                {rangeInvalid ? "Clear filters" : "Try again"}
              </ButtonLink>
            }
          />
        </div>
      ) : data.items.length === 0 ? (
        <div className="itn-state-panel">
          <EmptyState
            title="No itineraries found"
            description={
              hasFilters
                ? "Try another keyword, a wider trip length, or clear the filters to see every public itinerary."
                : "Public itineraries shared by Trava travelers will appear here."
            }
            action={
              hasFilters ? (
                <ButtonLink href={ROUTES.itineraries} variant="secondary" size="sm">
                  Clear filters
                </ButtonLink>
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
          <p className="itn-result-count" aria-live="polite">
            {data.total} {data.total === 1 ? "itinerary" : "itineraries"}
          </p>
          <ul className="itn-list mt-3">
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
        </>
      )}
    </>
  );
}

export default function ItinerariesPage({ searchParams }: ItinerariesPageProps) {
  return (
    <PublicShell mainLabel="Public itineraries" activeHref={ROUTES.itineraries}>
      <section className="itn-page-header" aria-labelledby="itineraries-heading">
        <div className="app-container">
          <div className="itn-header-row">
            <div className="itn-header-copy">
              <Eyebrow>Itineraries</Eyebrow>
              <Heading as="h1" id="itineraries-heading">
                Trips planned day by day
              </Heading>
              <Prose variant="lead" className="m-0">
                Read how other travelers paced their days and budgets, then clone a plan to make it
                your own.
              </Prose>
            </div>
            <ItineraryQuickLinks />
          </div>
        </div>
      </section>

      <section className="itn-section">
        <div className="app-container">
          <Suspense fallback={<ItineraryListSkeleton count={5} />}>
            <ItineraryResults searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </PublicShell>
  );
}
