"use client";

import { useRouter } from "next/navigation";
import { Pagination } from "@/components/ui";
import { ITINERARY_PAGE_SIZE } from "@/lib/api";
import { buildItineraryQueryHref } from "../itinerary-helpers";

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
  const router = useRouter();

  return (
    <Pagination
      className="itn-pagination"
      page={page}
      totalItems={totalItems}
      pageSize={pageSize}
      ariaLabel={ariaLabel}
      onPageChange={(nextPage) =>
        router.push(
          buildItineraryQueryHref(basePath, {
            ...preservedParams,
            page: nextPage > 1 ? nextPage : undefined,
          }),
        )
      }
    />
  );
}
