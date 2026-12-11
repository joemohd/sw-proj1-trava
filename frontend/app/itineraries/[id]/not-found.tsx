import { BackButton, ButtonLink, StatusPageShell } from "@/components/ui";
import { ROUTES } from "@/lib/routes";

export default function ItineraryNotFound() {
  return (
    <StatusPageShell
      label="Page not found"
      title="Itinerary not found"
      description="This itinerary may be private, removed by its author, or the link may be out of date."
      actions={
        <>
          <ButtonLink href={ROUTES.itineraries} variant="primary">
            Browse itineraries
          </ButtonLink>
          <BackButton fallbackHref={ROUTES.itineraries} variant="secondary" />
        </>
      }
    />
  );
}
