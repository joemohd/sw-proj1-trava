"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, type BudgetSummary } from "@/lib/api";
import { describeApiError } from "./itinerary-helpers";

export type BudgetLoader = (
  currency: string | undefined,
  signal: AbortSignal,
) => Promise<BudgetSummary>;

export interface UseItineraryBudgetOptions {
  /** Must be stable (module-level or useCallback). */
  load: BudgetLoader;
  /** Budget already rendered on the server (public view, ITN-21). */
  initial?: BudgetSummary | null;
  /** Changes after every itinerary mutation so the totals refresh (ITN-18). */
  revision?: number;
}

export interface ItineraryBudgetState {
  budget: BudgetSummary | null;
  loading: boolean;
  error: string | null;
  /** The currency in view: the one asked for, else the one the backend chose. */
  currency: string | null;
  setCurrency: (currency: string) => void;
  retry: () => void;
}

function budgetErrorMessage(err: unknown): string {
  // ITN-18: no live rates and no cached rates either
  if (err instanceof ApiError && err.status === 503) {
    return "Exchange rates are unavailable right now. Try again shortly or choose another currency.";
  }
  return describeApiError(err, "We could not load the budget summary.");
}

/**
 * ITN-14, ITN-18: budget summary in a chosen display currency. Without a
 * chosen currency the backend decides (owner: preferred currency, else USD).
 * The last good summary stays on screen while a new one loads or fails.
 */
export function useItineraryBudget({
  load,
  initial = null,
  revision = 0,
}: UseItineraryBudgetOptions): ItineraryBudgetState {
  const [currency, setCurrencyState] = useState<string | undefined>(initial?.currency);
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${currency ?? ""}|${revision}|${reloadKey}`;

  const [state, setState] = useState<{
    key: string | null;
    budget: BudgetSummary | null;
    error: string | null;
  }>(() => ({
    key: initial ? `${initial.currency}|${revision}|0` : null,
    budget: initial,
    error: null,
  }));

  const settled = state.key === requestKey;

  useEffect(() => {
    if (settled) return;
    const controller = new AbortController();
    load(currency, controller.signal)
      .then((budget) => {
        if (controller.signal.aborted) return;
        setState({ key: requestKey, budget, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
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

  return {
    budget: state.budget,
    loading: !settled,
    error: settled ? state.error : null,
    currency: currency ?? state.budget?.currency ?? null,
    setCurrency,
    retry,
  };
}
