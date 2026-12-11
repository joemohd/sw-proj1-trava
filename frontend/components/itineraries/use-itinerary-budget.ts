"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, type BudgetSummary } from "@/lib/api";
import { describeApiError } from "./itinerary-helpers";

type BudgetLoader = (
  currency: string | undefined,
  signal: AbortSignal,
) => Promise<BudgetSummary>;

export interface UseItineraryBudgetOptions {
  load: BudgetLoader;
  initial?: BudgetSummary | null;
  revision?: number;
}

export interface ItineraryBudgetState {
  budget: BudgetSummary | null;
  loading: boolean;
  error: string | null;
  currency: string | null;
  setCurrency: (currency: string) => void;
  retry: () => void;
}

interface BudgetFetchState {
  key: string | null;
  budget: BudgetSummary | null;
  error: string | null;
}

function budgetErrorMessage(err: unknown): string {
  if (err instanceof ApiError && err.status === 503) {
    return "Exchange rates are unavailable right now. Try again shortly or choose another currency.";
  }
  return describeApiError(err, "We could not load the budget summary.");
}

export function useItineraryBudget({
  load,
  initial = null,
  revision = 0,
}: UseItineraryBudgetOptions): ItineraryBudgetState {
  const [currency, setCurrencyState] = useState<string | undefined>(initial?.currency);
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${currency ?? ""}|${revision}|${reloadKey}`;

  const [state, setState] = useState<BudgetFetchState>(() => {
    let initialKey: string | null = null;
    if (initial) {
      initialKey = `${initial.currency}|${revision}|0`;
    }
    return {
      key: initialKey,
      budget: initial,
      error: null,
    };
  });

  const settled = state.key === requestKey;

  useEffect(() => {
    if (settled) {
      return;
    }
    const controller = new AbortController();
    load(currency, controller.signal)
      .then((budget) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({ key: requestKey, budget, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setState((previous) => ({
          key: requestKey,
          budget: previous.budget,
          error: budgetErrorMessage(err),
        }));
      });
    return () => controller.abort();
  }, [currency, load, requestKey, settled]);

  const setCurrency = useCallback((next: string) => {
    setCurrencyState(next.toUpperCase());
  }, []);
  const retry = useCallback(() => setReloadKey((value) => value + 1), []);

  let resolvedError: string | null = null;
  if (settled) {
    resolvedError = state.error;
  }

  return {
    budget: state.budget,
    loading: !settled,
    error: resolvedError,
    currency: currency ?? state.budget?.currency ?? null,
    setCurrency,
    retry,
  };
}
