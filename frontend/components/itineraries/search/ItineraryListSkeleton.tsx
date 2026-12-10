import { SkeletonLine } from "@/components/ui";

/** Calm loading rows matching the itinerary list rhythm (GEN-04). */
export function ItineraryListSkeleton({
  count = 4,
  label = "Loading itineraries",
}: {
  count?: number;
  label?: string;
}) {
  return (
    <div role="status" aria-busy="true" aria-label={label}>
      <div className="itn-list">
        {Array.from({ length: count }, (_, index) => (
          <div key={index} className="itn-skeleton-row">
            <SkeletonLine variant="short" />
            <SkeletonLine variant="title" />
            <SkeletonLine />
          </div>
        ))}
      </div>
    </div>
  );
}
