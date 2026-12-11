"use client";

import { UrlPagination as SharedUrlPagination } from "@/components/ui";
import { JOURNAL_PAGE_SIZE } from "@/lib/api";

export interface UrlPaginationProps {
  basePath: string;
  pageParam?: string;
  preservedParams?: Record<string, string | number | undefined | null>;
  page: number;
  totalItems: number;
  pageSize?: number;
  ariaLabel?: string;
}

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
