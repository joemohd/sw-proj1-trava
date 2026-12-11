import { Card, SkeletonBlock, SkeletonLine } from "@/components/ui";

export interface HotelResultsSkeletonProps {
  count?: number;
  label?: string;
}

export function HotelResultsSkeleton({ count = 4, label = "Loading hotels" }: HotelResultsSkeletonProps) {
  return (
    <div className="search-results-list" role="status" aria-busy="true" aria-label={label}>
      {Array.from({ length: count }, (_, index) => (
        <Card as="div" key={index} className="search-result-card hotel-result">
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
        </Card>
      ))}
    </div>
  );
}
