"use client";

import { UrlPagination } from "@/components/ui";
import { ITINERARY_PAGE_SIZE } from "@/lib/api";

export interface ItineraryUrlPaginationProps {
  basePath: string;
  preservedParams?: Record<string, string | number | undefined | null>;
  page: number;
  totalItems: number;
  pageSize?: number;
  ariaLabel: string;
}

/** URL-driven pagination for itinerary lists (GEN-05). */
export function ItineraryUrlPagination({
  basePath,
  preservedParams,
  page,
  totalItems,
  pageSize = ITINERARY_PAGE_SIZE,
  ariaLabel,
}: ItineraryUrlPaginationProps) {
  return (
    <UrlPagination
      className="itn-pagination"
      basePath={basePath}
      preservedParams={preservedParams}
      page={page}
      totalItems={totalItems}
      pageSize={pageSize}
      ariaLabel={ariaLabel}
    />
  );
}
