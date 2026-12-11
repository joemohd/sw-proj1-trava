"use client";

import { UrlPagination as SharedUrlPagination } from "@/components/ui";
import { JOURNAL_PAGE_SIZE } from "@/lib/api";

export interface UrlPaginationProps {
  /** Base pathname (e.g. `/journal`, `/journal/tags/kyoto`, `/authors/123`). */
  basePath: string;
  /** Query param name for the page number (defaults to `"page"`). */
  pageParam?: string;
  /** Additional query params to preserve across page changes. */
  preservedParams?: Record<string, string | number | undefined | null>;
  page: number;
  totalItems: number;
  pageSize?: number;
  ariaLabel?: string;
}

/**
 * URL-driven pagination wrapper around the shared `UrlPagination` primitive (GEN-05).
 */
export function UrlPagination({
  basePath,
  pageParam = "page",
  preservedParams,
  page,
  totalItems,
  pageSize = JOURNAL_PAGE_SIZE,
  ariaLabel = "Journal pagination",
}: UrlPaginationProps) {
  return (
    <div className="journal-pagination-wrap">
      <SharedUrlPagination
        basePath={basePath}
        pageParam={pageParam}
        preservedParams={preservedParams}
        page={page}
        totalItems={totalItems}
        pageSize={pageSize}
        ariaLabel={ariaLabel}
      />
    </div>
  );
}
