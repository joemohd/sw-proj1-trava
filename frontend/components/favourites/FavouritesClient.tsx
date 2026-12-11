"use client";

import "@/styles/favourites.css";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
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
  StarRating,
  useToast,
} from "@/components/ui";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  addFavourite,
  listFavourites,
  removeFavourite,
  type FavouriteItem,
  type FavouriteItemType,
  type FavouritesPage,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatShortDate, plural } from "@/lib/format";
import { ROUTES } from "@/lib/routes";

type FilterTab = "all" | FavouriteItemType;

interface TabOption {
  id: FilterTab;
  label: string;
}

const TABS: readonly TabOption[] = [
  { id: "all", label: "All saved" },
  { id: "hotel", label: "Hotels" },
  { id: "itinerary", label: "Itineraries" },
];

function FavouritesContent() {
  const { toast } = useToast();
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<FavouritesPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removingKey, setRemovingKey] = useState<string | null>(null);

  const fetchPage = useCallback(
    async (tab: FilterTab, pageNum: number, signal?: AbortSignal) => {
      let itemType: FavouriteItemType | undefined;
      if (tab !== "all") {
        itemType = tab;
      }
      try {
        const result = await listFavourites(
          { page: pageNum, itemType },
          { signal },
        );
        if (!signal?.aborted) {
          setData(result);
          setError(null);
          setLoading(false);
        }
      } catch (err) {
        if (!signal?.aborted) {
          let message = "Could not load your saved favourites.";
          if (err instanceof Error) {
            message = err.message;
          }
          setError(message);
          setLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void fetchPage(activeTab, page, controller.signal);
      }
    });
    return () => controller.abort();
  }, [activeTab, page, fetchPage]);

  const handleTabChange = (nextTab: FilterTab) => {
    if (nextTab === activeTab) {
      return;
    }
    setLoading(true);
    setError(null);
    setActiveTab(nextTab);
    setPage(1);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % TABS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + TABS.length) % TABS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = TABS.length - 1;
    }
    if (nextIndex === null) {
      return;
    }
    event.preventDefault();
    const target = TABS[nextIndex];
    handleTabChange(target.id);
    tabRefs.current[nextIndex]?.focus();
  };

  const handlePageChange = (nextPage: number) => {
    setLoading(true);
    setError(null);
    setPage(nextPage);
  };

  const handleRemove = async (item: FavouriteItem) => {
    const key = `${item.itemType}:${item.itemId}`;
    const snapshot = data;
    setRemovingKey(key);
    if (snapshot) {
      setData({
        ...snapshot,
        items: snapshot.items.filter((entry) => entry.id !== item.id),
        total: Math.max(0, snapshot.total - 1),
      });
    }
    try {
      await removeFavourite(item.itemType, item.itemId);
      toast("Removed from favourites", {
        undoLabel: "Undo",
        onUndo: () => {
          void addFavourite(item.itemType, item.itemId)
            .then(() => fetchPage(activeTab, page))
            .catch(() => {
              toast("Could not restore favourite. Please try again.");
            });
        },
      });
      const remainingOnPage = (snapshot?.items.length ?? 1) - 1;
      if (remainingOnPage === 0 && page > 1) {
        setPage(page - 1);
      } else {
        void fetchPage(activeTab, page);
      }
    } catch {
      if (snapshot) {
        setData(snapshot);
      }
      toast("Could not remove favourite. Please try again.");
    } finally {
      setRemovingKey(null);
    }
  };

  const panelId = `${baseId}-panel`;
  const activeTabId = `${baseId}-tab-${activeTab}`;

  let emptyTitle = "No saved favourites yet";
  let emptyDescription =
    "Save hotels and public itineraries while browsing to keep them within easy reach.";
  let emptyActions: ReactNode = (
    <div className="flex flex-wrap justify-center gap-3">
      <ButtonLink href={ROUTES.hotels} variant="primary" size="sm">
        Explore hotels
      </ButtonLink>
      <ButtonLink href={ROUTES.itineraries} variant="secondary" size="sm">
        Browse itineraries
      </ButtonLink>
    </div>
  );
  if (activeTab === "hotel") {
    emptyTitle = "No saved hotels yet";
    emptyDescription = "Bookmark hotels as you search to compare stays side by side.";
    emptyActions = (
      <ButtonLink href={ROUTES.hotels} variant="primary" size="sm">
        Explore hotels
      </ButtonLink>
    );
  } else if (activeTab === "itinerary") {
    emptyTitle = "No saved itineraries yet";
    emptyDescription = "Bookmark public itineraries for inspiration or cloning later.";
    emptyActions = (
      <ButtonLink href={ROUTES.itineraries} variant="primary" size="sm">
        Browse itineraries
      </ButtonLink>
    );
  }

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
          {TABS.map((tab, index) => {
            const isSelected = activeTab === tab.id;
            let tabClass = "fav-tab";
            if (isSelected) {
              tabClass = "fav-tab is-active";
            }
            let tabIndex = -1;
            if (isSelected) {
              tabIndex = 0;
            }
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                id={`${baseId}-tab-${tab.id}`}
                type="button"
                role="tab"
                tabIndex={tabIndex}
                aria-selected={isSelected}
                aria-controls={panelId}
                className={tabClass}
                onClick={() => handleTabChange(tab.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={activeTabId}
        aria-busy={loading}
      >
        {error && (
          <div role="alert" className="fav-alert">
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
          <div className="fav-grid" role="status" aria-label="Loading favourites">
            <SkeletonBlock className="fav-skeleton" />
            <SkeletonBlock className="fav-skeleton" />
            <SkeletonBlock className="fav-skeleton" />
          </div>
        )}

        {!loading && !error && data && data.items.length === 0 && (
          <EmptyState
            mark={<HeartIcon size={24} />}
            title={emptyTitle}
            description={emptyDescription}
            action={emptyActions}
          />
        )}

        {data && data.items.length > 0 && (
          <>
            <div className={cn("fav-grid", loading && "is-updating")}>
              {data.items.map((item) => {
                const key = `${item.itemType}:${item.itemId}`;
                const isRemoving = removingKey === key;
                if (item.itemType === "hotel" && item.hotel) {
                  const locationParts = [item.hotel.cityName, item.hotel.countryName].filter(Boolean);
                  let locationLabel = item.hotel.address ?? "";
                  if (locationParts.length > 0) {
                    locationLabel = locationParts.join(", ");
                  }
                  let ratingLabel = "No reviews yet";
                  if (item.hotel.averageRating > 0) {
                    ratingLabel = `Rating ${item.hotel.averageRating.toFixed(1)}`;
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
                      <p className="fav-card-meta tabular-val">
                        <StarRating
                          value={item.hotel.starClass}
                          max={5}
                          label={`${item.hotel.starClass}-star hotel`}
                        />
                        <span aria-hidden="true">·</span>
                        <span>{ratingLabel}</span>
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
                          aria-label={`Remove ${item.hotel.name} from favourites`}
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
                        {item.itinerary.countries.join(", ")} · {plural(item.itinerary.dayCount, "day", "days")}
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
                          aria-label={`Remove ${item.itinerary.title} from favourites`}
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
