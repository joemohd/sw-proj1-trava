"use client";

import { useCallback, type ReactNode } from "react";
import { getPublicItinerary, type PublicItineraryDetail } from "@/lib/api";
import { BudgetPanel } from "../BudgetPanel";
import { ItineraryTimeline } from "../ItineraryTimeline";
import { useItineraryBudget } from "../use-itinerary-budget";

export interface PublicItineraryBodyProps {
  itinerary: PublicItineraryDetail;
}

export function PublicItineraryBody({ itinerary }: PublicItineraryBodyProps) {
  const itineraryId = itinerary.id;
  const load = useCallback(
    (currency: string | undefined, signal: AbortSignal) =>
      getPublicItinerary(itineraryId, currency, { signal }).then((view) => view.budget),
    [itineraryId],
  );
  const budgetState = useItineraryBudget({ load, initial: itinerary.budget });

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
