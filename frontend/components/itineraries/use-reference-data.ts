"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getCountries,
  listItineraryCurrencies,
  listReferenceCities,
  type CityOption,
  type CountryOption,
  type CurrencyOption,
} from "@/lib/api";

/*
 * Seeded reference lists (GEN-12) shared by the itinerary forms: countries
 * (ITN-01), cities (ITN-05, ITN-16) and supported currencies (ITN-14, ITN-18).
 * Each list is fetched once per page load and shared between components; a
 * failed request is forgotten so "Try again" fetches it afresh.
 */

const cache = new Map<string, Promise<unknown>>();

function loadOnce<T>(key: string, load: () => Promise<T>): Promise<T> {
  let pending = cache.get(key) as Promise<T> | undefined;
  if (!pending) {
    pending = load();
    cache.set(key, pending);
    pending.catch(() => cache.delete(key));
  }
  return pending;
}

export interface ReferenceList<T> {
  data: T[] | null;
  error: boolean;
  loading: boolean;
  reload: () => void;
}

function useReferenceList<T>(key: string, load: () => Promise<T[]>): ReferenceList<T> {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ attempt: number; data: T[] | null; error: boolean }>({
    attempt: -1,
    data: null,
    error: false,
  });

  useEffect(() => {
    let active = true;
    loadOnce(key, load)
      .then((data) => {
        if (active) setState({ attempt, data, error: false });
      })
      .catch(() => {
        if (active) setState({ attempt, data: null, error: true });
      });
    return () => {
      active = false;
    };
    // `load` is a stable module-level function per key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  const settled = state.attempt === attempt;

  return {
    data: state.data,
    error: settled && state.error,
    loading: !settled && !state.data,
    reload,
  };
}

const loadCountries = () => getCountries();
const loadCities = () => listReferenceCities();
const loadCurrencies = () => listItineraryCurrencies();

/** ITN-01: GET /api/auth/countries */
export function useCountries(): ReferenceList<CountryOption> {
  return useReferenceList("countries", loadCountries);
}

/** ITN-05, ITN-16: GET /api/hotels/cities */
export function useCities(): ReferenceList<CityOption> {
  return useReferenceList("cities", loadCities);
}

/** ITN-14, ITN-16, ITN-18: GET /api/itineraries/currencies */
export function useCurrencies(): ReferenceList<CurrencyOption> {
  return useReferenceList("currencies", loadCurrencies);
}
