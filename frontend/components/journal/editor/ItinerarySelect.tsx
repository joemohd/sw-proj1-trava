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
  let suffix: string;
  if (visibility === "public") {
    suffix = "Public";
  } else {
    suffix = "Private";
  }
  return `${item.title} (${suffix})`;
}

interface ItineraryFetchState {
  key: number | null;
  items: PublicItinerarySummary[];
  error: string | null;
}

export interface ItinerarySelectProps {
  value: string;
  onChange: (itineraryId: string) => void;
  onItinerariesLoaded?: (items: PublicItinerarySummary[]) => void;
  disabled?: boolean;
}

export function ItinerarySelect({
  value,
  onChange,
  onItinerariesLoaded,
  disabled = false,
}: ItinerarySelectProps) {
  const [reloadKey, setReloadKey] = useState(0);
  const [fetchState, setFetchState] = useState<ItineraryFetchState>({
    key: null,
    items: [],
    error: null,
  });

  const loading = fetchState.key !== reloadKey;
  const itineraries = fetchState.items;
  let error: string | null;
  if (loading) {
    error = null;
  } else {
    error = fetchState.error;
  }

  useEffect(() => {
    const controller = new AbortController();

    const loadAll = async () => {
      const firstPage = await listMyItineraries(1, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) {
        return;
      }

      const items = [...firstPage.items];
      const pagesToFetch = Math.min(firstPage.totalPages, MAX_ITINERARY_PAGES);

      if (pagesToFetch > 1) {
        const restPromises = Array.from({ length: pagesToFetch - 1 }, (_, i) =>
          listMyItineraries(i + 2, { signal: controller.signal }),
        );
        const settled = await Promise.allSettled(restPromises);
        if (controller.signal.aborted) {
          return;
        }

        const seen = new Set(items.map((item) => item.id));
        for (const result of settled) {
          if (result.status !== "fulfilled") {
            continue;
          }
          for (const item of result.value.items) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              items.push(item);
            }
          }
        }
      }

      setFetchState({ key: reloadKey, items, error: null });
      onItinerariesLoaded?.(items);
    };

    loadAll().catch((err: unknown) => {
      if (controller.signal.aborted) {
        return;
      }
      let msg: string;
      if (err instanceof ApiError) {
        msg = err.messages[0];
      } else {
        msg = "Could not load your itineraries.";
      }
      setFetchState({ key: reloadKey, items: [], error: msg });
    });

    return () => {
      controller.abort();
    };
  }, [onItinerariesLoaded, reloadKey]);

  let options: SelectOption[];
  if (loading) {
    options = [{ value: "", label: "Loading itineraries…" }];
  } else {
    options = [
      { value: "", label: "No itinerary" },
      ...itineraries.map((item) => ({
        value: item.id,
        label: formatItineraryLabel(item),
      })),
    ];
  }

  if (!loading && value && !options.some((opt) => opt.value === value)) {
    options.push({ value, label: "Currently attached itinerary" });
  }

  let selectedValue: string;
  if (loading) {
    selectedValue = "";
  } else {
    selectedValue = value;
  }

  return (
    <div>
      <Select
        label="Attached itinerary"
        hint="Only public itineraries are shown on the published post."
        value={selectedValue}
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
