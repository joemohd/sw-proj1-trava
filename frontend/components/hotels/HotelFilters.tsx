"use client";

import { useState } from "react";
import { RefineFilters } from "@/components/search/RefineFilters";
import { Select } from "@/components/ui";
import {
  buildHotelSearchHref,
  HOTEL_SORT_OPTIONS,
  withoutFilters,
  type HotelSearchCriteria,
  type HotelSortKey,
} from "@/lib/hotels/search-params";

export interface HotelFiltersProps {
  criteria: HotelSearchCriteria;
  initialPriceError?: string;
}

const RATING_OPTIONS = [
  { value: "", label: "Any rating" },
  { value: "5", label: "5 only" },
  { value: "4", label: "4 and up" },
  { value: "3", label: "3 and up" },
  { value: "2", label: "2 and up" },
  { value: "1", label: "1 and up" },
];

export function HotelFilters({ criteria, initialPriceError }: HotelFiltersProps) {
  const [minRating, setMinRating] = useState(criteria.minRating ? String(criteria.minRating) : "");

  return (
    <RefineFilters
      initial={criteria}
      initialPriceError={initialPriceError}
      priceLabel="Price per night (USD)"
      sortOptions={HOTEL_SORT_OPTIONS}
      sortActive={criteria.sort !== ""}
      extraActive={criteria.minRating !== undefined}
      extraFields={<Select
        label="Guest rating"
        options={RATING_OPTIONS}
        value={minRating}
        onChange={(event) => setMinRating(event.target.value)}
        hint={minRating ? "Hotels without ratings yet are hidden." : undefined}
      />}
      clearHref={buildHotelSearchHref(withoutFilters(criteria))}
      getHref={({ minPrice, maxPrice, sort }) => buildHotelSearchHref({
        ...criteria,
        minPrice,
        maxPrice,
        minRating: minRating ? Number(minRating) : undefined,
        sort: sort as HotelSortKey,
        page: 1,
      })}
    />
  );
}
