import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import "@/styles/itineraries.css";
import { getCachedCountries } from "@/components/itineraries/cached-reference";
import {
  buildCountryNames,
  DEFAULT_CURRENCY,
  formatCountries,
  formatDateSpan,
  formatDayCount,
  ITINERARY_CACHE_TAGS,
} from "@/components/itineraries/itinerary-helpers";
import { PublicItineraryActions } from "@/components/itineraries/public/PublicItineraryActions";
import { PublicItineraryBody } from "@/components/itineraries/public/PublicItineraryBody";
import { PublicShell } from "@/components/layout/PublicShell";
import { Breadcrumbs, Eyebrow, Heading, SkeletonBlock, SkeletonLine } from "@/components/ui";
import { ApiError, getPublicItinerary, type PublicItineraryDetail } from "@/lib/api";
import { ROUTES } from "@/lib/routes";

interface ItineraryRouteParams {
  id: string;
}

interface ItineraryPageProps {
  params: Promise<ItineraryRouteParams>;
}

async function getCachedPublicItinerary(itineraryId: string): Promise<PublicItineraryDetail | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(ITINERARY_CACHE_TAGS.publicAll, ITINERARY_CACHE_TAGS.public(itineraryId));

  try {
    return await getPublicItinerary(itineraryId, DEFAULT_CURRENCY);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
      return null;
    }
    throw err;
  }
}

export async function generateMetadata({ params }: ItineraryPageProps): Promise<Metadata> {
  const { id } = await params;
  const itinerary = await getCachedPublicItinerary(id);

  if (!itinerary) {
    return { title: "Itinerary not found — Trava" };
  }

  const cities = [...new Set(itinerary.cityGroups.map((group) => group.city.name))];
  let place = "";
  if (cities.length > 0) {
    place = ` through ${cities.slice(0, 3).join(", ")}`;
  }
  return {
    title: `${itinerary.title} — Itineraries — Trava`,
    description: `A ${formatDayCount(itinerary.dayCount)} itinerary${place} by ${
      itinerary.author.name || "a Trava traveler"
    }, with daily plans and a budget.`,
  };
}

function ItineraryDetailSkeleton() {
  return (
    <div className="app-container itn-page" role="status" aria-busy="true" aria-label="Loading itinerary">
      <div className="itn-skeleton-stack">
        <SkeletonLine variant="short" />
        <SkeletonLine variant="title" />
        <SkeletonLine variant="short" />
        <SkeletonBlock className="itn-skeleton-block" />
      </div>
    </div>
  );
}

async function ItineraryDetailContent({ params }: ItineraryPageProps) {
  const { id } = await params;
  const [itinerary, countries] = await Promise.all([
    getCachedPublicItinerary(id),
    getCachedCountries(),
  ]);

  if (!itinerary) {
    notFound();
  }

  const countryNames = buildCountryNames(countries);

  let authorNode: ReactNode = <span>By a Trava traveler</span>;
  if (itinerary.author.name) {
    authorNode = (
      <span>
        By{" "}
        <Link href={ROUTES.author(itinerary.author.id, "itineraries")} className="itn-link">
          {itinerary.author.name}
        </Link>
      </span>
    );
  }

  let clonedFromNode: ReactNode = null;
  if (itinerary.clonedFrom) {
    let clonedAuthorNode: ReactNode = "a Trava traveler";
    if (itinerary.clonedFrom.author.name) {
      clonedAuthorNode = (
        <Link href={ROUTES.author(itinerary.clonedFrom.author.id, "itineraries")} className="itn-link">
          {itinerary.clonedFrom.author.name}
        </Link>
      );
    }
    clonedFromNode = (
      <p className="itn-attribution">
        Adapted from “{itinerary.clonedFrom.title}” by {clonedAuthorNode}
      </p>
    );
  }

  return (
    <div className="app-container itn-page">
      <Breadcrumbs
        items={[{ label: "Itineraries", href: ROUTES.itineraries }, { label: itinerary.title }]}
        className="mb-6"
      />

      <header className="itn-head">
        <div className="itn-head-copy">
          <Eyebrow>{formatCountries(itinerary.countries, countryNames)}</Eyebrow>
          <Heading as="h1" className="itn-title">
            {itinerary.title}
          </Heading>
          <p className="itn-meta">
            <span>{formatDateSpan(itinerary.startDate, itinerary.endDate)}</span>
            <span aria-hidden="true">·</span>
            <span>{formatDayCount(itinerary.dayCount)}</span>
            <span aria-hidden="true">·</span>
            {authorNode}
          </p>
          {clonedFromNode}
        </div>
        <PublicItineraryActions
          itineraryId={itinerary.id}
          authorId={itinerary.author.id}
          title={itinerary.title}
        />
      </header>

      <PublicItineraryBody itinerary={itinerary} />
    </div>
  );
}

export default function PublicItineraryPage({ params }: ItineraryPageProps) {
  return (
    <PublicShell mainLabel="Itinerary">
      <Suspense fallback={<ItineraryDetailSkeleton />}>
        <ItineraryDetailContent params={params} />
      </Suspense>
    </PublicShell>
  );
}
