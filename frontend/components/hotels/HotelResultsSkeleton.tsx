import { SkeletonBlock, SkeletonLine } from "@/components/ui";

/** Loading placeholder matching HotelResultCard's layout. */
export function HotelResultsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="hotel-results-skeleton" role="status" aria-label="Loading hotels">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="hotel-result hotel-result-skeleton">
          <SkeletonBlock className="hotel-result-media" />
          <div className="hotel-result-body">
            <SkeletonLine variant="short" />
            <SkeletonLine variant="title" />
            <SkeletonLine variant="short" />
          </div>
          <div className="hotel-result-price">
            <SkeletonLine variant="short" />
            <SkeletonLine variant="short" />
          </div>
        </div>
      ))}
    </div>
  );
}
