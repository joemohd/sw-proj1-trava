import { Card, SkeletonLine } from "@/components/ui";

export interface ItineraryListSkeletonProps {
  count?: number;
  label?: string;
  cards?: boolean;
}

export function ItineraryListSkeleton({
  count = 4,
  label = "Loading itineraries",
  cards = false,
}: ItineraryListSkeletonProps) {
  let listClassName: string;
  if (cards) {
    listClassName = "search-results-list";
  } else {
    listClassName = "itn-list";
  }

  return (
    <div role="status" aria-busy="true" aria-label={label}>
      <div className={listClassName}>
        {Array.from({ length: count }, (_, index) => {
          const lines = (
            <>
              <SkeletonLine variant="short" />
              <SkeletonLine variant="title" />
              <SkeletonLine />
            </>
          );

          if (cards) {
            return (
              <Card as="div" key={index} className="search-result-card itn-result-card itn-row-main">
                {lines}
              </Card>
            );
          }

          return (
            <div key={index} className="itn-skeleton-row">{lines}</div>
          );
        })}
      </div>
    </div>
  );
}
