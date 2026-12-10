"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, getMyItinerary, type ItineraryDetail } from "@/lib/api";
import { describeApiError } from "../itinerary-helpers";
import { expirePublicItinerary } from "../expire-cache";

export interface MyItineraryState {
  detail: ItineraryDetail | null;
  loading: boolean;
  notFound: boolean;
  error: string | null;
  /** Bumped after every applied mutation so the budget summary refreshes (ITN-18). */
  revision: number;
  /** Replaces local state with the itinerary a mutation returned. */
  apply: (detail: ItineraryDetail) => void;
  reload: () => void;
}

/**
 * ITN-03: loads one of the signed-in traveler's itineraries in the browser
 * (cookies via the /api rewrite). Another user's itinerary is a 404 (ACC-11).
 */
export function useMyItinerary(itineraryId: string): MyItineraryState {
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${itineraryId}:${reloadKey}`;
  const [state, setState] = useState<{
    key: string | null;
    detail: ItineraryDetail | null;
    notFound: boolean;
    error: string | null;
  }>({ key: null, detail: null, notFound: false, error: null });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getMyItinerary(itineraryId, { signal: controller.signal })
      .then((detail) => {
        if (controller.signal.aborted) return;
        setState({ key: requestKey, detail, notFound: false, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const missing = err instanceof ApiError && (err.status === 404 || err.status === 400);
        setState({
          key: requestKey,
          detail: null,
          notFound: missing,
          error: missing ? null : describeApiError(err, "We could not load this itinerary."),
        });
      });
    return () => controller.abort();
  }, [itineraryId, requestKey]);

  const apply = useCallback((detail: ItineraryDetail) => {
    setState((previous) => ({ ...previous, detail }));
    setRevision((value) => value + 1);
    // Keep the cached public page (and its 404 for private plans) in step
    expirePublicItinerary(detail.id);
  }, []);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  const loading = state.key !== requestKey;

  return {
    detail: loading ? null : state.detail,
    loading,
    notFound: !loading && state.notFound,
    error: loading ? null : state.error,
    revision,
    apply,
    reload,
  };
}
