"use client";

import { useRouter } from "next/navigation";
import { buildQueryHref, type QueryParams } from "@/lib/query";
import { Pagination } from "./Pagination";

export interface UrlPaginationProps {
  /** Base pathname used when `buildHref` is not provided. */
  basePath?: string;
  /** Query parameter name for the page number (defaults to `"page"`). */
  pageParam?: string;
  /** Additional query parameters to preserve when building URLs from `basePath`. */
  preservedParams?: QueryParams;
  /** Custom URL builder for pages with specialized query serializers. */
  buildHref?: (nextPage: number) => string;
  page: number;
  totalItems: number;
  pageSize?: number;
  ariaLabel?: string;
  className?: string;
}

/**
 * URL-driven pagination wrapper around `Pagination` (GEN-05).
 */
export function UrlPagination({
  basePath = "",
  pageParam = "page",
  preservedParams,
  buildHref,
  page,
  totalItems,
  pageSize,
  ariaLabel = "Pagination",
  className,
}: UrlPaginationProps) {
  const router = useRouter();

  const handlePageChange = (nextPage: number) => {
    const href = buildHref
      ? buildHref(nextPage)
      : buildQueryHref(basePath, {
          ...preservedParams,
          [pageParam]: nextPage > 1 ? nextPage : undefined,
        });
    router.push(href);
  };

  return (
    <Pagination
      className={className}
      page={page}
      totalItems={totalItems}
      pageSize={pageSize}
      onPageChange={handlePageChange}
      ariaLabel={ariaLabel}
    />
  );
}
