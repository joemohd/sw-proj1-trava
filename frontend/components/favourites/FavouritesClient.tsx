"use client";

import "@/styles/favourites.css";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Button,
  ButtonLink,
  EmptyState,
  Eyebrow,
  Heading,
  HeartIcon,
  HotelIcon,
  MapIcon,
  MetaText,
  Pagination,
  SkeletonBlock,
  useToast,
} from "@/components/ui";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  listFavourites,
  removeFavourite,
  type FavouriteItem,
  type FavouriteItemType,
  type FavouritesPage,
} from "@/lib/api";
import { formatShortDate } from "@/lib/format";
import { ROUTES } from "@/lib/routes";

type FilterTab = "all" | FavouriteItemType;

const TABS: readonly { id: FilterTab; label: string }[] = [
  { id: "all", label: "All saved" },
  { id: "hotel", label: "Hotels" },
  { id: "itinerary", label: "Itineraries" },
];

function FavouritesContent() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<FavouritesPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removingKey, setRemovingKey] = useState<string | null>(null);

  const fetchPage = useCallback(
    async (targetTab: FilterTab, targetPage: number, signal?: AbortSignal) => {
      let itemType: FavouriteItemType | undefined;
      if (targetTab !== "all") {
        itemType = targetTab;
      }
      try {
        const result = await listFavourites(
          { page: targetPage, itemType },
          { signal },
        );
        if (!signal?.aborted) {
          setData(result);
          setError(null);
        }
      } catch (err) {
        if (!signal?.aborted) {
          let message = "Could not load your saved favourites.";
          if (err instanceof Error) {
            message = err.message;
          }
          setError(message);
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    let itemType: FavouriteItemType | undefined;
    if (activeTab !== "all") {
      itemType = activeTab;
    }
    listFavourites({ page, itemType }, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          let message = "Could not load your saved favourites.";
          if (err instanceof Error) {
            message = err.message;
          }
          setError(message);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [activeTab, page]);

  const handleTabChange = (nextTab: FilterTab) => {
    setLoading(true);
    setError(null);
    setActiveTab(nextTab);
    setPage(1);
  };

  const handlePageChange = (nextPage: number) => {
    setLoading(true);
    setError(null);
    setPage(nextPage);
  };

  const handleRemove = async (item: FavouriteItem) => {
    const key = `${item.itemType}:${item.itemId}`;
    setRemovingKey(key);
    try {
      await removeFavourite(item.itemType, item.itemId);
      toast("Removed from favourites.");
      const remainingOnPage = (data?.items.length ?? 1) - 1;
      let nextPage = page;
      if (remainingOnPage === 0 && page > 1) {
        nextPage = page - 1;
        setPage(nextPage);
      } else {
        await fetchPage(activeTab, nextPage);
      }
    } catch {
      toast("Could not remove favourite. Please try again.");
    } finally {
      setRemovingKey(null);
    }
  };

  return (
    <div className="app-container fav-page">
      <header className="fav-header">
        <Eyebrow>Saved collection</Eyebrow>
        <Heading as="h1" className="fav-title">
          Your Favourites
        </Heading>
        <p className="fav-subtitle">
          Hotels and public itineraries you have bookmarked for upcoming journeys.
        </p>

        <div className="fav-tabs" role="tablist" aria-label="Filter favourites">
          {TABS.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={isSelected ? "fav-tab is-active" : "fav-tab"}
                onClick={() => handleTabChange(tab.id)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-subtle bg-bg-secondary px-4 py-3 text-sm text-text-primary"
        >
          <span>{error}</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setLoading(true);
              setError(null);
              void fetchPage(activeTab, page);
            }}
          >
            Try again
          </Button>
        </div>
      )}

      {loading && !data && (
        <div className="fav-grid" role="status" aria-busy="true" aria-label="Loading favourites">
          <SkeletonBlock className="fav-skeleton" />
          <SkeletonBlock className="fav-skeleton" />
          <SkeletonBlock className="fav-skeleton" />
        </div>
      )}

      {!loading && !error && data && data.items.length === 0 && (
        <EmptyState
          mark={<HeartIcon size={24} />}
          title="No saved favourites yet"
          description="Save hotels and public itineraries while browsing to keep them within easy reach."
          action={
            <div className="flex flex-wrap gap-3 justify-center">
              <ButtonLink href={ROUTES.hotels} variant="primary" size="sm">
                Explore hotels
              </ButtonLink>
              <ButtonLink href={ROUTES.itineraries} variant="secondary" size="sm">
                Browse itineraries
              </ButtonLink>
            </div>
          }
        />
      )}

      {data && data.items.length > 0 && (
        <>
          <div className="fav-grid">
            {data.items.map((item) => {
              const key = `${item.itemType}:${item.itemId}`;
              const isRemoving = removingKey === key;
              if (item.itemType === "hotel" && item.hotel) {
                const locationParts = [item.hotel.cityName, item.hotel.countryName].filter(Boolean);
                let locationLabel = item.hotel.address ?? "";
                if (locationParts.length > 0) {
                  locationLabel = locationParts.join(", ");
                }
                return (
                  <article key={item.id} className="fav-card">
                    <div className="fav-card-top">
                      <span className="fav-badge">
                        <HotelIcon size={13} />
                        Hotel
                      </span>
                      <MetaText tabular>Saved {formatShortDate(item.createdAt)}</MetaText>
                    </div>
                    <h2 className="fav-card-title">
                      <Link href={ROUTES.hotel(item.hotel.id)} className="fav-card-link">
                        {item.hotel.name}
                      </Link>
                    </h2>
                    {locationLabel && <p className="fav-card-meta">{locationLabel}</p>}
                    <p className="fav-card-meta tabular-nums">
                      {item.hotel.starClass} ★ · Rating {item.hotel.averageRating.toFixed(1)}
                    </p>
                    <div className="fav-card-actions">
                      <ButtonLink href={ROUTES.hotel(item.hotel.id)} variant="secondary" size="sm">
                        View hotel
                      </ButtonLink>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isRemoving}
                        onClick={() => void handleRemove(item)}
                      >
                        Remove
                      </Button>
                    </div>
                  </article>
                );
              }

              if (item.itemType === "itinerary" && item.itinerary) {
                let authorLabel = "Trava traveler";
                if (item.itinerary.authorName) {
                  authorLabel = item.itinerary.authorName;
                }
                return (
                  <article key={item.id} className="fav-card">
                    <div className="fav-card-top">
                      <span className="fav-badge">
                        <MapIcon size={13} />
                        Itinerary
                      </span>
                      <MetaText tabular>Saved {formatShortDate(item.createdAt)}</MetaText>
                    </div>
                    <h2 className="fav-card-title">
                      <Link href={ROUTES.itinerary(item.itinerary.id)} className="fav-card-link">
                        {item.itinerary.title}
                      </Link>
                    </h2>
                    <p className="fav-card-meta">
                      {item.itinerary.countries.join(", ")} · {item.itinerary.dayCount} days
                    </p>
                    <p className="fav-card-meta">By {authorLabel}</p>
                    <div className="fav-card-actions">
                      <ButtonLink href={ROUTES.itinerary(item.itinerary.id)} variant="secondary" size="sm">
                        View itinerary
                      </ButtonLink>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isRemoving}
                        onClick={() => void handleRemove(item)}
                      >
                        Remove
                      </Button>
                    </div>
                  </article>
                );
              }

              return null;
            })}
          </div>

          {data.totalPages > 1 && (
            <div className="mt-8">
              <Pagination
                page={data.page}
                totalItems={data.total}
                pageSize={data.pageSize}
                onPageChange={handlePageChange}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function FavouritesClient() {
  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="Favourites">
      {() => <FavouritesContent />}
    </AuthenticatedShell>
  );
}
