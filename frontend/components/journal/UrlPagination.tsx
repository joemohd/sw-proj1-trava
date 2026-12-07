"use client";

import { useRouter } from "next/navigation";
import { Pagination } from "@/components/ui";
import { JOURNAL_PAGE_SIZE } from "@/lib/api/journal";
import { buildQueryHref } from "./journal-helpers";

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
 * URL-driven pagination wrapper around the shared `Pagination` primitive (GEN-05).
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
  const router = useRouter();

  const handlePageChange = (nextPage: number) => {
    const href = buildQueryHref(basePath, {
      ...preservedParams,
      [pageParam]: nextPage > 1 ? nextPage : undefined,
    });
    router.push(href);
  };

  return (
    <div className="journal-pagination-wrap">
      <Pagination
        page={page}
        totalItems={totalItems}
        pageSize={pageSize}
        onPageChange={handlePageChange}
        ariaLabel={ariaLabel}
      />
    </div>
  );
}
