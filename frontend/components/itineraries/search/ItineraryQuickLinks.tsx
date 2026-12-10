"use client";

import { ButtonLink } from "@/components/ui";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { ROUTES } from "@/lib/routes";

/** Planner shortcuts on /itineraries, shown only to signed-in travelers (ITN-01, ITN-03). */
export function ItineraryQuickLinks() {
  const user = useCachedAuthUser();

  if (user?.role !== "user") {
    return null;
  }

  return (
    <div className="itn-quick-links">
      <ButtonLink href={ROUTES.myItineraries} variant="secondary" size="sm">
        My itineraries
      </ButtonLink>
      <ButtonLink href={ROUTES.newItinerary} variant="primary" size="sm">
        New itinerary
      </ButtonLink>
    </div>
  );
}
