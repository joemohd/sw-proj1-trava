"use client";

import { useState } from "react";
import { RefineFilters, type ActiveFilterChip } from "@/components/search/RefineFilters";
import { Select } from "@/components/ui";
import { formatCents } from "@/lib/format";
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

  const activeChips: ActiveFilterChip[] = [];
  if (criteria.minPrice !== undefined) {
    activeChips.push({
      key: "minPrice",
      label: `Min ${formatCents(criteria.minPrice)}`,
      removeHref: buildHotelSearchHref({ ...criteria, minPrice: undefined, page: 1 }),
    });
  }
  if (criteria.maxPrice !== undefined) {
    activeChips.push({
      key: "maxPrice",
      label: `Max ${formatCents(criteria.maxPrice)}`,
      removeHref: buildHotelSearchHref({ ...criteria, maxPrice: undefined, page: 1 }),
    });
  }
  if (criteria.minRating !== undefined) {
    const ratingOption = RATING_OPTIONS.find((option) => option.value === String(criteria.minRating));
    activeChips.push({
      key: "minRating",
      label: `Rating: ${ratingOption?.label ?? `${criteria.minRating}+`}`,
      removeHref: buildHotelSearchHref({ ...criteria, minRating: undefined, page: 1 }),
    });
  }
  if (criteria.sort !== "") {
    const sortOption = HOTEL_SORT_OPTIONS.find((option) => option.value === criteria.sort);
    activeChips.push({
      key: "sortBy",
      label: sortOption?.label ?? criteria.sort,
      removeHref: buildHotelSearchHref({ ...criteria, sort: "", page: 1 }),
    });
  }

  return (
    <RefineFilters
      initial={criteria}
      initialPriceError={initialPriceError}
      priceLabel="Price per night (USD)"
      sortOptions={HOTEL_SORT_OPTIONS}
      sortActive={criteria.sort !== ""}
      extraActive={criteria.minRating !== undefined}
      activeChips={activeChips}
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
