"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Badge,
  Breadcrumbs,
  Button,
  ButtonLink,
  EmptyState,
  Eyebrow,
  Heading,
  HotelIcon,
  PenLineIcon,
  PlaneIcon,
  SkeletonBlock,
  SkeletonLine,
  Tag,
  useToast,
} from "@/components/ui";
import { getItineraryBudgetSummary, type ItineraryCityGroup, type ItineraryDetail } from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { BudgetPanel } from "../BudgetPanel";
import { ItineraryTimeline } from "../ItineraryTimeline";
import {
  buildCountryNames,
  formatCountries,
  formatDateSpan,
  formatDayCount,
} from "../itinerary-helpers";
import { FlightSearchDialog } from "../launchers/FlightSearchDialog";
import { HotelSearchDialog } from "../launchers/HotelSearchDialog";
import { useItineraryBudget } from "../use-itinerary-budget";
import { useCountries } from "../use-reference-data";
import { DeleteItineraryDialog, PdfExportButton, VisibilitySwitch } from "./OwnerControls";
import { useMyItinerary } from "./use-my-itinerary";

export function OwnerItinerarySkeleton() {
  return (
    <div className="itn-skeleton-stack" role="status" aria-busy="true" aria-label="Loading itinerary">
      <SkeletonLine variant="short" />
      <SkeletonLine variant="title" />
      <SkeletonLine variant="short" />
      <SkeletonBlock className="itn-skeleton-block" />
    </div>
  );
}

export function OwnerItineraryMissing({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  if (error) {
    return (
      <div className="itn-state-panel" role="alert">
        <EmptyState
          mark="!"
          title="Could not load this itinerary"
          description={error}
          action={
            <Button variant="secondary" onClick={onRetry}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }
  return (
    <div className="itn-state-panel">
      <EmptyState
        title="Itinerary not found"
        description="It may have been deleted, or it belongs to another account."
        action={<ButtonLink href={ROUTES.myItineraries}>Back to my itineraries</ButtonLink>}
      />
    </div>
  );
}

/** Title block shared by the dossier and the planner (ITN-01, ITN-20, ITN-21). */
export function OwnerItineraryHeading({
  itinerary,
  countryNames,
}: {
  itinerary: ItineraryDetail;
  countryNames: Map<string, string> | undefined;
}) {
  return (
    <div className="itn-head-copy">
      <Eyebrow>{formatCountries(itinerary.countries, countryNames)}</Eyebrow>
      <Heading as="h1" className="itn-title">
        {itinerary.title}
      </Heading>
      <p className="itn-meta">
        {itinerary.visibility === "public" ? <Badge tone="accent">Public</Badge> : <Tag variant="muted">Private</Tag>}
        <span>{formatDateSpan(itinerary.startDate, itinerary.endDate)}</span>
        <span aria-hidden="true">·</span>
        <span>{formatDayCount(itinerary.dayCount)}</span>
      </p>
      {itinerary.clonedFrom && (
        <p className="itn-attribution">
          Cloned from “{itinerary.clonedFrom.title}” by{" "}
          {itinerary.clonedFrom.author.name ? (
            <Link href={ROUTES.author(itinerary.clonedFrom.author.id)} className="itn-link">
              {itinerary.clonedFrom.author.name}
            </Link>
          ) : (
            "a Trava traveler"
          )}
        </p>
      )}
    </div>
  );
}

function DossierContent({ itineraryId }: { itineraryId: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const itinerary = useMyItinerary(itineraryId);
  const countries = useCountries();
  const countryNames = countries.data ? buildCountryNames(countries.data) : undefined;

  const load = useCallback(
    (currency: string | undefined, signal: AbortSignal) =>
      getItineraryBudgetSummary(itineraryId, currency, { signal }),
    [itineraryId],
  );
  const budgetState = useItineraryBudget({ load, revision: itinerary.revision });

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [hotelGroup, setHotelGroup] = useState<ItineraryCityGroup | null>(null);
  const [flightsOpen, setFlightsOpen] = useState(false);

  if (itinerary.loading) return <OwnerItinerarySkeleton />;
  const detail = itinerary.detail;
  if (!detail) return <OwnerItineraryMissing error={itinerary.error} onRetry={itinerary.reload} />;

  return (
    <>
      <Breadcrumbs
        items={[{ label: "My itineraries", href: ROUTES.myItineraries }, { label: detail.title }]}
        className="mb-6"
      />

      <header className="itn-head">
        <OwnerItineraryHeading itinerary={detail} countryNames={countryNames} />
        <div className="itn-head-actions">
          <ButtonLink href={ROUTES.editItinerary(detail.id)} size="sm">
            <PenLineIcon size={15} />
            Edit itinerary
          </ButtonLink>
          <PdfExportButton itineraryId={detail.id} title={detail.title} />
          {detail.visibility === "public" && (
            <ButtonLink href={ROUTES.itinerary(detail.id)} variant="secondary" size="sm">
              View public page
            </ButtonLink>
          )}
          <Button variant="ghost" size="sm" onClick={() => setDeleteOpen(true)}>
            Delete
          </Button>
        </div>
      </header>

      <div className="itn-layout">
        <div className="itn-main">
          <div className="itn-panel">
            <VisibilitySwitch itinerary={detail} onUpdated={itinerary.apply} />
          </div>

          {detail.days.length === 0 ? (
            <div className="itn-state-panel">
              <EmptyState
                title="No days planned yet"
                description="Add days with a city, notes, activities and budgets in the planner."
                action={<ButtonLink href={ROUTES.editItinerary(detail.id)}>Open the planner</ButtonLink>}
              />
            </div>
          ) : (
            <>
              {/* ITN-26: flights to the city of the first day */}
              <div className="itn-launchers">
                <p className="itn-launchers-copy">
                  Getting there: search flights to {detail.days[0].city.name} for your trip dates.
                </p>
                <Button variant="secondary" size="sm" onClick={() => setFlightsOpen(true)}>
                  <PlaneIcon size={15} />
                  Find flights for this trip
                </Button>
              </div>

              <ItineraryTimeline
                detail={detail}
                budget={budgetState.budget}
                showBookings
                renderGroupActions={(group) => (
                  <Button variant="ghost" size="sm" onClick={() => setHotelGroup(group)}>
                    <HotelIcon size={15} />
                    Find hotels for this stay
                  </Button>
                )}
              />
            </>
          )}
        </div>

        <aside className="itn-aside" aria-label="Budget">
          <BudgetPanel state={budgetState} showBookings />
        </aside>
      </div>

      <DeleteItineraryDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        itinerary={detail}
        onDeleted={() => {
          toast("Itinerary deleted");
          router.push(ROUTES.myItineraries);
        }}
      />
      <HotelSearchDialog
        open={hotelGroup !== null}
        onOpenChange={(open) => {
          if (!open) setHotelGroup(null);
        }}
        itineraryId={detail.id}
        group={hotelGroup}
      />
      {flightsOpen && (
        <FlightSearchDialog open={flightsOpen} onOpenChange={setFlightsOpen} itinerary={detail} />
      )}
    </>
  );
}

/** Authenticated owner dossier for /itineraries/mine/[id] (ITN-03, ITN-18, ITN-25..ITN-28). */
export function ItineraryDossierView({ itineraryId }: { itineraryId: string }) {
  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="Itinerary dossier">
      {() => (
        <div className="app-container itn-page">
          <DossierContent itineraryId={itineraryId} />
        </div>
      )}
    </AuthenticatedShell>
  );
}
