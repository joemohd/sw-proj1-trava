import type { ReactNode } from "react";
import { EmptyState } from "@/components/ui";
import type { PublicPostsPage } from "@/lib/api/journal";
import { PostCard } from "./PostCard";
import { UrlPagination } from "./UrlPagination";

export interface PostListProps {
  data: PublicPostsPage;
  basePath: string;
  pageParam?: string;
  preservedParams?: Record<string, string | number | undefined | null>;
  headingLevel?: "h2" | "h3";
  emptyTitle: string;
  emptyDescription: string;
  emptyAction?: ReactNode;
  paginationLabel?: string;
}

/**
 * Reusable paginated post list with editorial empty state (BLG-02, GEN-04, GEN-05).
 */
export function PostList({
  data,
  basePath,
  pageParam = "page",
  preservedParams,
  headingLevel = "h2",
  emptyTitle,
  emptyDescription,
  emptyAction,
  paginationLabel = "Journal posts pagination",
}: PostListProps) {
  if (data.items.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }

  return (
    <div>
      <ul className="journal-post-list">
        {data.items.map((post) => (
          <li key={post.id} className="journal-post-item">
            <PostCard post={post} headingLevel={headingLevel} />
          </li>
        ))}
      </ul>

      {data.total > 0 && (
        <UrlPagination
          basePath={basePath}
          pageParam={pageParam}
          preservedParams={preservedParams}
          page={data.page}
          totalItems={data.total}
          pageSize={data.pageSize}
          ariaLabel={paginationLabel}
        />
      )}
    </div>
  );
}
