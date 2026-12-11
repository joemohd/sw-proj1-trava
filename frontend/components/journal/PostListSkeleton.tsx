import { Card, SkeletonLine } from "@/components/ui";
import "@/components/search/search-presentation.css";

export interface PostListSkeletonProps {
  count?: number;
  label?: string;
}

/**
 * Calm loading skeleton matching the card rhythm of `PostCard` (GEN-04).
 */
export function PostListSkeleton({
  count = 4,
  label = "Loading journal stories",
}: PostListSkeletonProps) {
  return (
    <div role="status" aria-busy="true" aria-label={label}>
      <div className="search-results-list">
        {Array.from({ length: count }, (_, idx) => (
          <Card key={idx} as="div" className="search-result-card journal-skeleton-item">
            <SkeletonLine variant="short" />
            <SkeletonLine variant="title" />
            <SkeletonLine />
            <SkeletonLine variant="short" />
          </Card>
        ))}
      </div>
    </div>
  );
}
