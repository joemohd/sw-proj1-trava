"use client";

import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { getMyProfile, getPublicItinerary, type PublicItineraryDetail } from "@/lib/api";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { BudgetPanel } from "../BudgetPanel";
import { ItineraryTimeline } from "../ItineraryTimeline";
import { useItineraryBudget } from "../use-itinerary-budget";

export interface PublicItineraryBodyProps {
  itinerary: PublicItineraryDetail;
}

export function PublicItineraryBody({ itinerary }: PublicItineraryBodyProps) {
  const itineraryId = itinerary.id;
  const user = useCachedAuthUser();
  const preferredSyncedRef = useRef(false);
  const load = useCallback(
    (currency: string | undefined, signal: AbortSignal) =>
      getPublicItinerary(itineraryId, currency, { signal }).then((view) => view.budget),
    [itineraryId],
  );
  const budgetState = useItineraryBudget({ load, initial: itinerary.budget });
  const { setCurrency } = budgetState;

  useEffect(() => {
    if (preferredSyncedRef.current || !user) {
      return;
    }
    preferredSyncedRef.current = true;
    const controller = new AbortController();
    getMyProfile({ signal: controller.signal })
      .then((profile) => {
        if (controller.signal.aborted) {
          return;
        }
        const preferred = profile.preferredCurrency?.trim().toUpperCase();
        if (preferred && preferred !== itinerary.budget.currency.toUpperCase()) {
          setCurrency(preferred);
        }
      })
      .catch(() => {
      });
    return () => controller.abort();
  }, [user, itinerary.budget.currency, setCurrency]);

  let mainContent: ReactNode;
  if (itinerary.days.length > 0) {
    mainContent = <ItineraryTimeline detail={itinerary} budget={budgetState.budget} />;
  } else {
    mainContent = <p className="itn-notice">The author has not added any days yet.</p>;
  }

  return (
    <div className="itn-layout">
      <div className="itn-main">{mainContent}</div>
      <aside className="itn-aside" aria-label="Budget">
        <BudgetPanel state={budgetState} />
      </aside>
    </div>
  );
}
