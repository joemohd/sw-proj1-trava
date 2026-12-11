import { Card, SkeletonLine } from "@/components/ui";

/** Calm loading placeholders matching public cards or private list rows (GEN-04). */
export function ItineraryListSkeleton({
  count = 4,
  label = "Loading itineraries",
  cards = false,
}: {
  count?: number;
  label?: string;
  cards?: boolean;
}) {
  return (
    <div role="status" aria-busy="true" aria-label={label}>
      <div className={cards ? "search-results-list" : "itn-list"}>
        {Array.from({ length: count }, (_, index) => {
          const lines = (
            <>
              <SkeletonLine variant="short" />
              <SkeletonLine variant="title" />
              <SkeletonLine />
            </>
          );

          return cards ? (
            <Card as="div" key={index} className="search-result-card itn-result-card itn-row-main">
              {lines}
            </Card>
          ) : (
            <div key={index} className="itn-skeleton-row">{lines}</div>
          );
        })}
      </div>
    </div>
  );
}
