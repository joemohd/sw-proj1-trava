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

interface ReferenceListFetchState<T> {
  attempt: number;
  data: T[] | null;
  error: boolean;
}

function useReferenceList<T>(key: string, load: () => Promise<T[]>): ReferenceList<T> {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ReferenceListFetchState<T>>({
    attempt: -1,
    data: null,
    error: false,
  });

  useEffect(() => {
    let active = true;
    loadOnce(key, load)
      .then((data) => {
        if (active) {
          setState({ attempt, data, error: false });
        }
      })
      .catch(() => {
        if (active) {
          setState({ attempt, data: null, error: true });
        }
      });
    return () => {
      active = false;
    };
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

export function useCountries(): ReferenceList<CountryOption> {
  return useReferenceList("countries", loadCountries);
}

export function useCities(): ReferenceList<CityOption> {
  return useReferenceList("cities", loadCities);
}

export function useCurrencies(): ReferenceList<CurrencyOption> {
  return useReferenceList("currencies", loadCurrencies);
}
