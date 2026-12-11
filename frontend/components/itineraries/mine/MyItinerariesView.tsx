"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Badge,
  Button,
  ButtonLink,
  EmptyState,
  Eyebrow,
  Heading,
  MapIcon,
  Pagination,
  useToast,
} from "@/components/ui";
import {
  ITINERARY_PAGE_SIZE,
  listMyItineraries,
  updateItinerary,
  type ItinerariesPage,
  type ItinerarySummary,
} from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { buildQueryHref, parsePositivePage } from "@/lib/query";
import {
  buildCountryNames,
  describeApiError,
  formatCountries,
  formatDateWithYear,
  formatDayCount,
} from "../itinerary-helpers";
import { expirePublicItinerary } from "../expire-cache";
import { ItineraryListSkeleton } from "../search/ItineraryListSkeleton";
import { useCountries } from "../use-reference-data";
import { DeleteItineraryDialog } from "./OwnerControls";

interface MyItineraryRowProps {
  itinerary: ItinerarySummary;
  countryNames: Map<string, string> | undefined;
  toggling: boolean;
  onToggleVisibility: (itinerary: ItinerarySummary) => void;
  onRequestDelete: (itinerary: ItinerarySummary) => void;
}

interface MyItinerariesFetchState {
  key: string | null;
  data: ItinerariesPage | null;
  errorMessage: string | null;
}

function MyItineraryRow({
  itinerary,
  countryNames,
  toggling,
  onToggleVisibility,
  onRequestDelete,
}: MyItineraryRowProps) {
  const isPublic = itinerary.visibility === "public";
  let badgeTone: "accent" | "neutral" = "neutral";
  let visibilityLabel = "Private";
  let toggleActionLabel = "Make public";
  if (isPublic) {
    badgeTone = "accent";
    visibilityLabel = "Public";
    toggleActionLabel = "Make private";
  }

  let toggleStatus: "pending" | "idle" = "idle";
  if (toggling) {
    toggleStatus = "pending";
  }

  return (
    <li className="itn-row">
      <article className="itn-row-main" aria-labelledby={`itn-mine-${itinerary.id}`}>
        <div className="itn-title-row">
          <Badge tone={badgeTone}>
            {visibilityLabel}
          </Badge>
          <span className="itn-meta">{formatCountries(itinerary.countries, countryNames)}</span>
        </div>
        <h2 className="itn-row-title" id={`itn-mine-${itinerary.id}`}>
          <Link href={ROUTES.myItinerary(itinerary.id)} className="itn-row-title-link">
            {itinerary.title}
          </Link>
        </h2>
        <p className="itn-meta">
          <span>
            Starts <time dateTime={itinerary.startDate}>{formatDateWithYear(itinerary.startDate)}</time>
          </span>
          <span aria-hidden="true">·</span>
          <span>{formatDayCount(itinerary.dayCount)}</span>
          <span aria-hidden="true">·</span>
          <span>
            Updated <time dateTime={itinerary.updatedAt}>{formatDateWithYear(itinerary.updatedAt)}</time>
          </span>
        </p>
      </article>

      <div className="itn-row-actions" role="group" aria-label={`Actions for ${itinerary.title}`}>
        <ButtonLink href={ROUTES.myItinerary(itinerary.id)} variant="ghost" size="sm">
          View
        </ButtonLink>
        <ButtonLink href={ROUTES.editItinerary(itinerary.id)} variant="secondary" size="sm">
          Edit
        </ButtonLink>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onToggleVisibility(itinerary)}
          disabled={toggling}
          status={toggleStatus}
          pendingLabel="Saving…"
        >
          {toggleActionLabel}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Delete ${itinerary.title}`}
          onClick={() => onRequestDelete(itinerary)}
        >
          Delete
        </Button>
      </div>
    </li>
  );
}

function MyItinerariesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const countries = useCountries();
  let countryNames: Map<string, string> | undefined;
  if (countries.data) {
    countryNames = buildCountryNames(countries.data);
  }

  const page = parsePositivePage(searchParams.get("page"));
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${page}:${reloadKey}`;
  const [fetchState, setFetchState] = useState<MyItinerariesFetchState>({
    key: null,
    data: null,
    errorMessage: null,
  });
  const loading = fetchState.key !== requestKey;
  const data = fetchState.data;
  let errorMessage: string | null = null;
  if (!loading) {
    errorMessage = fetchState.errorMessage;
  }

  const [deleteTarget, setDeleteTarget] = useState<ItinerarySummary | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const navigateToPage = useCallback(
    (nextPage: number, replace = false) => {
      let pageParam: number | undefined;
      if (nextPage > 1) {
        pageParam = nextPage;
      }
      const target = buildQueryHref(ROUTES.myItineraries, {
        page: pageParam,
      });
      if (replace) {
        router.replace(target);
      }
      else {
        router.push(target);
      }
    },
    [router],
  );

  useEffect(() => {
    const controller = new AbortController();
    listMyItineraries(page, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) {
          return;
        }
        if (res.items.length === 0 && page > 1) {
          navigateToPage(Math.max(1, Math.min(page - 1, res.totalPages || 1)), true);
          return;
        }
        setFetchState({ key: requestKey, data: res, errorMessage: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setFetchState({
          key: requestKey,
          data: null,
          errorMessage: describeApiError(err, "We could not load your itineraries."),
        });
      });
    return () => controller.abort();
  }, [navigateToPage, page, requestKey]);

  const handleToggleVisibility = async (itinerary: ItinerarySummary) => {
    if (togglingId) {
      return;
    }
    let visibility: "public" | "private" = "public";
    if (itinerary.visibility === "public") {
      visibility = "private";
    }
    setTogglingId(itinerary.id);
    try {
      const updated = await updateItinerary(itinerary.id, { visibility });
      expirePublicItinerary(itinerary.id);
      setFetchState((previous) => {
        if (!previous.data) {
          return previous;
        }
        return {
          ...previous,
          data: {
            ...previous.data,
            items: previous.data.items.map((item) => {
              if (item.id === updated.id) {
                return { ...item, visibility: updated.visibility, updatedAt: updated.updatedAt };
              }
              return item;
            }),
          },
        };
      });
      if (visibility === "public") {
        toast(`“${itinerary.title}” is now public`);
      } else {
        toast(`“${itinerary.title}” is now private`);
      }
    } catch (err) {
      toast(describeApiError(err, "Visibility could not be changed. Try again."));
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleted = () => {
    const removedLastOnPage = (data?.items.length ?? 0) <= 1;
    setDeleteTarget(null);
    toast("Itinerary deleted");
    if (removedLastOnPage && page > 1) {
      navigateToPage(page - 1, true);
    }
    else {
      setReloadKey((value) => value + 1);
    }
  };

  if (loading) {
    return <ItineraryListSkeleton label="Loading your itineraries" />;
  }

  if (errorMessage) {
    return (
      <div className="itn-state-panel" role="alert">
        <EmptyState
          mark="!"
          title="Could not load your itineraries"
          description={errorMessage}
          action={
            <Button variant="secondary" onClick={() => setReloadKey((value) => value + 1)}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  if (!data || data.items.length === 0) {
    return (
      <div className="itn-state-panel">
        <EmptyState
          title="No itineraries yet"
          description="Plan a trip day by day with activities, budgets and transport, or clone a public itinerary to start from someone else's plan."
          action={
            <div className="itn-actions">
              <ButtonLink href={ROUTES.newItinerary}>Create itinerary</ButtonLink>
              <ButtonLink href={ROUTES.itineraries} variant="secondary">
                Explore public itineraries
              </ButtonLink>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <>
      <ul className="itn-list">
        {data.items.map((itinerary) => (
          <MyItineraryRow
            key={itinerary.id}
            itinerary={itinerary}
            countryNames={countryNames}
            toggling={togglingId === itinerary.id}
            onToggleVisibility={(target) => void handleToggleVisibility(target)}
            onRequestDelete={setDeleteTarget}
          />
        ))}
      </ul>

      {data.total > (data.pageSize || ITINERARY_PAGE_SIZE) && (
        <Pagination
          className="itn-pagination"
          page={data.page}
          totalItems={data.total}
          pageSize={data.pageSize || ITINERARY_PAGE_SIZE}
          onPageChange={(nextPage) => navigateToPage(nextPage)}
          ariaLabel="My itineraries pagination"
        />
      )}

      <DeleteItineraryDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        itinerary={deleteTarget}
        onDeleted={handleDeleted}
      />
    </>
  );
}

export function MyItinerariesView() {
  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="My itineraries">
      {() => (
        <div className="app-container itn-page">
          <header className="itn-head">
            <div className="itn-head-copy">
              <Eyebrow>Itineraries</Eyebrow>
              <Heading as="h1">My itineraries</Heading>
            </div>
            <div className="itn-head-actions">
              <ButtonLink href={ROUTES.itineraries} variant="secondary" size="sm">
                Explore public itineraries
              </ButtonLink>
              <ButtonLink href={ROUTES.newItinerary} size="sm">
                <MapIcon size={15} />
                Create itinerary
              </ButtonLink>
            </div>
          </header>

          <Suspense fallback={<ItineraryListSkeleton label="Loading your itineraries" />}>
            <MyItinerariesContent />
          </Suspense>
        </div>
      )}
    </AuthenticatedShell>
  );
}
