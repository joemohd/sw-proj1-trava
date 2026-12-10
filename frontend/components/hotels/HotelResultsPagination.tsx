"use client";

import { useRouter } from "next/navigation";
import { Pagination } from "@/components/ui";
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
  const router = useRouter();
  return (
    <div className="hotel-pagination">
      <Pagination
        page={criteria.page}
        totalItems={totalItems}
        pageSize={HOTEL_PAGE_SIZE}
        onPageChange={(page) => router.push(buildHotelSearchHref({ ...criteria, page }))}
        ariaLabel="Hotel results pages"
      />
    </div>
  );
}
