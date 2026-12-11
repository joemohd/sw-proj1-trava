"use client";

import { buildQueryHref, type QueryParams } from "@/lib/query";
import { Pagination } from "./Pagination";

export interface UrlPaginationProps {
  basePath?: string;
  pageParam?: string;
  preservedParams?: QueryParams;
  buildHref?: (nextPage: number) => string;
  page: number;
  totalItems: number;
  pageSize?: number;
  ariaLabel?: string;
  className?: string;
}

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
  const resolveHref = (nextPage: number): string => {
    if (buildHref) {
      return buildHref(nextPage);
    }
    let pageValue: number | undefined;
    if (nextPage > 1) {
      pageValue = nextPage;
    }
    return buildQueryHref(basePath, {
      ...preservedParams,
      [pageParam]: pageValue,
    });
  };

  return (
    <Pagination
      className={className}
      page={page}
      totalItems={totalItems}
      pageSize={pageSize}
      buildHref={resolveHref}
      ariaLabel={ariaLabel}
    />
  );
}
