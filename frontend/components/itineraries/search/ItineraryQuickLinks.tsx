"use client";

import { ButtonLink } from "@/components/ui";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { ROUTES } from "@/lib/routes";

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
