"use client";

import { useEffect, useState } from "react";
import { Button, Select, type SelectOption } from "@/components/ui";
import {
  ApiError,
  listMyItineraries,
  type PublicItinerarySummary,
} from "@/lib/api";

const MAX_ITINERARY_PAGES = 5;

function formatItineraryLabel(item: PublicItinerarySummary): string {
  const visibility = item.visibility.toLowerCase();
  const suffix = visibility === "public" ? "Public" : "Private";
  return `${item.title} (${suffix})`;
}

export interface ItinerarySelectProps {
  value: string;
  onChange: (itineraryId: string) => void;
  disabled?: boolean;
}

/**
 * Optional selector for attaching one of the author's itineraries to a post (BLG-13).
 * Loads page 1 and fetches remaining pages (up to 5) when totalPages > 1.
 */
export function ItinerarySelect({
  value,
  onChange,
  disabled = false,
}: ItinerarySelectProps) {
  const [reloadKey, setReloadKey] = useState(0);
  const [fetchState, setFetchState] = useState<{
    key: number | null;
    items: PublicItinerarySummary[];
    error: string | null;
  }>({ key: null, items: [], error: null });

  const loading = fetchState.key !== reloadKey;
  const itineraries = fetchState.items;
  const error = loading ? null : fetchState.error;

  useEffect(() => {
    const controller = new AbortController();

    const loadAll = async () => {
      const firstPage = await listMyItineraries(1, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;

      const items = [...firstPage.items];
      const pagesToFetch = Math.min(firstPage.totalPages, MAX_ITINERARY_PAGES);

      if (pagesToFetch > 1) {
        const restPromises = Array.from({ length: pagesToFetch - 1 }, (_, i) =>
          listMyItineraries(i + 2, { signal: controller.signal }),
        );
        const settled = await Promise.allSettled(restPromises);
        if (controller.signal.aborted) return;

        const seen = new Set(items.map((item) => item.id));
        for (const result of settled) {
          if (result.status !== "fulfilled") continue;
          for (const item of result.value.items) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              items.push(item);
            }
          }
        }
      }

      setFetchState({ key: reloadKey, items, error: null });
    };

    loadAll().catch((err: unknown) => {
      if (controller.signal.aborted) return;
      const msg =
        err instanceof ApiError
          ? err.messages[0]
          : "Could not load your itineraries.";
      setFetchState({ key: reloadKey, items: [], error: msg });
    });

    return () => {
      controller.abort();
    };
  }, [reloadKey]);

  const options: SelectOption[] = loading
    ? [{ value: "", label: "Loading itineraries…" }]
    : [
        { value: "", label: "No itinerary" },
        ...itineraries.map((item) => ({
          value: item.id,
          label: formatItineraryLabel(item),
        })),
      ];

  // Preserve an already-attached itinerary if it wasn't returned in the first pages
  if (!loading && value && !options.some((opt) => opt.value === value)) {
    options.push({ value, label: "Currently attached itinerary" });
  }

  return (
    <div>
      <Select
        label="Attached itinerary"
        hint="Only public itineraries are shown on the published post."
        value={loading ? "" : value}
        disabled={disabled || loading}
        options={options}
        onChange={(event) => onChange(event.target.value)}
      />

      {error && (
        <div className="je-itinerary-error" role="alert">
          <span>{error}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setReloadKey((k) => k + 1)}
          >
            Retry
          </Button>
        </div>
      )}
    </div>
  );
}
