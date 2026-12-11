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
  revision: number;
  apply: (detail: ItineraryDetail) => void;
  reload: () => void;
}

interface MyItineraryFetchState {
  key: string | null;
  detail: ItineraryDetail | null;
  notFound: boolean;
  error: string | null;
}

export function useMyItinerary(itineraryId: string): MyItineraryState {
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${itineraryId}:${reloadKey}`;
  const [state, setState] = useState<MyItineraryFetchState>({
    key: null,
    detail: null,
    notFound: false,
    error: null,
  });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getMyItinerary(itineraryId, { signal: controller.signal })
      .then((detail) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({ key: requestKey, detail, notFound: false, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        const missing = err instanceof ApiError && (err.status === 404 || err.status === 400);
        let error: string | null = null;
        if (!missing) {
          error = describeApiError(err, "We could not load this itinerary.");
        }
        setState({
          key: requestKey,
          detail: null,
          notFound: missing,
          error,
        });
      });
    return () => controller.abort();
  }, [itineraryId, requestKey]);

  const apply = useCallback((detail: ItineraryDetail) => {
    setState((previous) => ({ ...previous, detail }));
    setRevision((value) => value + 1);
    expirePublicItinerary(detail.id);
  }, []);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  const loading = state.key !== requestKey;
  let detail: ItineraryDetail | null = null;
  let error: string | null = null;
  if (!loading) {
    detail = state.detail;
    error = state.error;
  }

  return {
    detail,
    loading,
    notFound: !loading && state.notFound,
    error,
    revision,
    apply,
    reload,
  };
}
