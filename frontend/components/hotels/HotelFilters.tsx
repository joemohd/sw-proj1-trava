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
  let initialMinRating = "";
  if (criteria.minRating) {
    initialMinRating = String(criteria.minRating);
  }
  const [minRating, setMinRating] = useState(initialMinRating);

  let ratingHint: string | undefined;
  if (minRating) {
    ratingHint = "Hotels without ratings yet are hidden.";
  }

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
        hint={ratingHint}
      />}
      clearHref={buildHotelSearchHref(withoutFilters(criteria))}
      getHref={({ minPrice, maxPrice, sort }) => {
        let parsedMinRating: number | undefined;
        if (minRating) {
          parsedMinRating = Number(minRating);
        }
        return buildHotelSearchHref({
          ...criteria,
          minPrice,
          maxPrice,
          minRating: parsedMinRating,
          sort: sort as HotelSortKey,
          page: 1,
        });
      }}
    />
  );
}
