"use client";

import { UrlPagination } from "@/components/ui";
import {
  buildHotelSearchHref,
  HOTEL_PAGE_SIZE,
  type HotelSearchCriteria,
} from "@/lib/hotels/search-params";

export interface HotelResultsPaginationProps {
  criteria: HotelSearchCriteria;
  totalItems: number;
}

export function HotelResultsPagination({
  criteria,
  totalItems,
}: HotelResultsPaginationProps) {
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
