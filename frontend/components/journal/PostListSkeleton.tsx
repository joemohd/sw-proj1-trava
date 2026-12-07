import { SkeletonLine } from "@/components/ui";

export interface PostListSkeletonProps {
  count?: number;
  label?: string;
}

/**
 * Calm loading skeleton matching the rhythm of `PostCard` rows (GEN-04).
 */
export function PostListSkeleton({
  count = 4,
  label = "Loading journal stories",
}: PostListSkeletonProps) {
  return (
    <div role="status" aria-busy="true" aria-label={label}>
      <div className="journal-post-list">
        {Array.from({ length: count }, (_, idx) => (
          <div key={idx} className="journal-skeleton-item">
            <SkeletonLine variant="short" />
            <SkeletonLine variant="title" />
            <SkeletonLine />
            <SkeletonLine variant="short" />
          </div>
        ))}
      </div>
    </div>
  );
}
