"use client";

import { UrlPagination } from "@/components/ui";
import {
  buildHotelSearchHref,
  HOTEL_PAGE_SIZE,
  type HotelSearchCriteria,
} from "@/lib/hotels/search-params";

/** URL-driven pagination that keeps every search criterion (GEN-05, HTL-12). */
export function HotelResultsPagination({
  criteria,
  totalItems,
}: {
  criteria: HotelSearchCriteria;
  totalItems: number;
}) {
  return (
    <UrlPagination
      page={criteria.page}
      totalItems={totalItems}
      pageSize={HOTEL_PAGE_SIZE}
      buildHref={(page) => buildHotelSearchHref({ ...criteria, page })}
      ariaLabel="Hotel results pages"
    />
  );
}
