import type { ReactNode } from "react";
import { SearchResultsHeader } from "@/components/search/SearchPresentation";
import { EmptyState, UrlPagination } from "@/components/ui";
import type { PublicPostsPage } from "@/lib/api";
import "@/components/search/search-presentation.css";
import { PostCard } from "./PostCard";

export interface PostListProps {
  data: PublicPostsPage;
  basePath: string;
  pageParam?: string;
  preservedParams?: Record<string, string | number | undefined | null>;
  headingLevel?: "h2" | "h3";
  resultsHeading?: string;
  emptyTitle: string;
  emptyDescription: string;
  emptyAction?: ReactNode;
  paginationLabel?: string;
}

/**
 * Reusable paginated post list aligned with SearchPresentation (BLG-02, GEN-04, GEN-05).
 */
export function PostList({
  data,
  basePath,
  pageParam = "page",
  preservedParams,
  headingLevel = "h2",
  resultsHeading,
  emptyTitle,
  emptyDescription,
  emptyAction,
  paginationLabel = "Journal posts pagination",
}: PostListProps) {
  if (data.items.length === 0) {
    return (
      <EmptyState
        className="search-results-empty"
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }

  return (
    <section
      className="search-results-stack"
      aria-labelledby={resultsHeading ? "journal-results-heading" : undefined}
    >
      {resultsHeading && (
        <SearchResultsHeader
          id="journal-results-heading"
          title={resultsHeading}
          count={`${data.total} ${data.total === 1 ? "story" : "stories"}`}
        />
      )}

      <ul className="search-results-list" aria-label="Journal stories">
        {data.items.map((post) => (
          <li key={post.id}>
            <PostCard post={post} headingLevel={headingLevel} />
          </li>
        ))}
      </ul>

      {data.total > data.pageSize && (
        <UrlPagination
          basePath={basePath}
          pageParam={pageParam}
          preservedParams={preservedParams}
          page={data.page}
          totalItems={data.total}
          pageSize={data.pageSize}
          ariaLabel={paginationLabel}
          className="journal-pagination-wrap"
        />
      )}
    </section>
  );
}
