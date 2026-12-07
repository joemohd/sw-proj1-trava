import { ButtonLink, CardLabel, MetaText } from "@/components/ui";
import type { AttachedItinerary } from "@/lib/api/journal";
import { ROUTES } from "@/lib/routes";
import { formatCompactDateUtc } from "./journal-helpers";

export interface ItineraryCalloutProps {
  itinerary: AttachedItinerary;
}

/**
 * Editorial callout card linking a post to its attached public itinerary (BLG-13).
 */
export function ItineraryCallout({ itinerary }: ItineraryCalloutProps) {
  const formattedStart = formatCompactDateUtc(itinerary.startDate);

  return (
    <aside
      className="journal-itinerary-callout"
      aria-label={`Attached itinerary: ${itinerary.title}`}
    >
      <div className="journal-itinerary-copy">
        <CardLabel>Attached itinerary</CardLabel>
        <h2 className="journal-itinerary-title">{itinerary.title}</h2>
        {formattedStart && (
          <MetaText tabular>Starts {formattedStart}</MetaText>
        )}
      </div>

      <ButtonLink
        href={ROUTES.itinerary(itinerary.id)}
        variant="secondary"
        size="sm"
      >
        View itinerary
      </ButtonLink>
    </aside>
  );
}
