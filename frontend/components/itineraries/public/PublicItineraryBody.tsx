"use client";

import { useCallback } from "react";
import { getPublicItinerary, type PublicItineraryDetail } from "@/lib/api";
import { BudgetPanel } from "../BudgetPanel";
import { ItineraryTimeline } from "../ItineraryTimeline";
import { useItineraryBudget } from "../use-itinerary-budget";

export interface PublicItineraryBodyProps {
  itinerary: PublicItineraryDetail;
}

/**
 * ITN-09, ITN-18, ITN-21: the public timeline with a sticky budget panel.
 * The server renders the USD summary; switching currency refetches the public
 * view with `?currency=` so group subtotals and day totals follow along.
 */
export function PublicItineraryBody({ itinerary }: PublicItineraryBodyProps) {
  const itineraryId = itinerary.id;
  const load = useCallback(
    (currency: string | undefined, signal: AbortSignal) =>
      getPublicItinerary(itineraryId, currency, { signal }).then((view) => view.budget),
    [itineraryId],
  );
  const budgetState = useItineraryBudget({ load, initial: itinerary.budget });

  return (
    <div className="itn-layout">
      <div className="itn-main">
        {itinerary.days.length > 0 ? (
          <ItineraryTimeline detail={itinerary} budget={budgetState.budget} />
        ) : (
          <p className="itn-notice">The author has not added any days yet.</p>
        )}
      </div>
      <aside className="itn-aside" aria-label="Budget">
        <BudgetPanel state={budgetState} />
      </aside>
    </div>
  );
}
