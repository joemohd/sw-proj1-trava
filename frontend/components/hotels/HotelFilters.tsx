"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Input, Select } from "@/components/ui";
import {
  buildHotelSearchHref,
  hasActiveFilters,
  HOTEL_SORT_OPTIONS,
  withoutFilters,
  type HotelSearchCriteria,
  type HotelSortKey,
} from "@/lib/hotels/search-params";
import { centsToDollarsInput, dollarsToCents } from "@/lib/hotels/stay";

export interface HotelFiltersProps {
  criteria: HotelSearchCriteria;
  /** Server-side price check of the current URL (e.g. min > max). */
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

interface FilterErrors {
  minPrice?: string;
  maxPrice?: string;
}

/**
 * Price-per-night range, minimum rating and sort (HTL-12). Dollars typed by
 * the user become integer cents in the URL and API (PAY-04). Applying keeps
 * the destination, dates and party size, and resets to page 1.
 */
export function HotelFilters({ criteria, initialPriceError }: HotelFiltersProps) {
  const router = useRouter();
  const [minPrice, setMinPrice] = useState(centsToDollarsInput(criteria.minPrice));
  const [maxPrice, setMaxPrice] = useState(centsToDollarsInput(criteria.maxPrice));
  const [minRating, setMinRating] = useState(criteria.minRating ? String(criteria.minRating) : "");
  const [sort, setSort] = useState<HotelSortKey>(criteria.sort);
  const [errors, setErrors] = useState<FilterErrors>(
    initialPriceError ? { maxPrice: initialPriceError } : {},
  );
  // Below 64rem the panel collapses; open it when there's an error to show.
  const [expanded, setExpanded] = useState(Boolean(initialPriceError));
  const activeCount = [
    criteria.minPrice !== undefined || criteria.maxPrice !== undefined,
    criteria.minRating !== undefined,
    criteria.sort !== "",
  ].filter(Boolean).length;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const minCents = dollarsToCents(minPrice);
    const maxCents = dollarsToCents(maxPrice);
    const nextErrors: FilterErrors = {
      minPrice: minCents === null ? "Enter an amount like 80 or 79.50." : undefined,
      maxPrice: maxCents === null ? "Enter an amount like 250 or 249.99." : undefined,
    };
    if (
      typeof minCents === "number" &&
      typeof maxCents === "number" &&
      minCents > maxCents
    ) {
      nextErrors.maxPrice = "The maximum must be at least the minimum.";
    }
    setErrors(nextErrors);
    if (nextErrors.minPrice || nextErrors.maxPrice) return;

    router.push(
      buildHotelSearchHref({
        ...criteria,
        minPrice: minCents ?? undefined,
        maxPrice: maxCents ?? undefined,
        minRating: minRating ? Number(minRating) : undefined,
        sort,
        page: 1,
      }),
    );
  };

  return (
    <form
      className="hotel-filters"
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="hotel-filters-heading"
    >
      <div className="hotel-filters-head">
        <h2 id="hotel-filters-heading" className="hotel-filters-title">
          Refine
        </h2>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="hotel-filters-toggle"
          aria-expanded={expanded}
          aria-controls="hotel-filters-panel"
          onClick={() => setExpanded((open) => !open)}
        >
          {expanded ? "Hide filters" : "Filters & sort"}
          {activeCount > 0 && ` (${activeCount})`}
        </Button>
        {hasActiveFilters(criteria) && (
          <Link href={buildHotelSearchHref(withoutFilters(criteria))} className="hotel-text-link">
            Clear filters
          </Link>
        )}
      </div>

      <div
        id="hotel-filters-panel"
        className="hotel-filters-panel"
        data-expanded={expanded ? "true" : "false"}
      >
        <fieldset className="hotel-filters-group">
          <legend className="field-label">Price per night (USD)</legend>
          <div className="hotel-price-range">
            <Input
              label="Min"
              inputMode="decimal"
              placeholder="0"
              value={minPrice}
              onChange={(event) => {
                setMinPrice(event.target.value);
                setErrors((prev) => ({ ...prev, minPrice: undefined }));
              }}
              error={errors.minPrice}
              disableNativeValidation
            />
            <Input
              label="Max"
              inputMode="decimal"
              placeholder="Any"
              value={maxPrice}
              onChange={(event) => {
                setMaxPrice(event.target.value);
                setErrors((prev) => ({ ...prev, maxPrice: undefined }));
              }}
              error={errors.maxPrice}
              disableNativeValidation
            />
          </div>
          <p className="hotel-filters-note">Both ends are included.</p>
        </fieldset>

        <Select
          label="Guest rating"
          options={RATING_OPTIONS}
          value={minRating}
          onChange={(event) => setMinRating(event.target.value)}
          hint={minRating ? "Hotels without ratings yet are hidden." : undefined}
        />

        <Select
          label="Sort by"
          options={HOTEL_SORT_OPTIONS}
          value={sort}
          onChange={(event) => setSort(event.target.value as HotelSortKey)}
        />

        <Button type="submit" variant="secondary" size="sm">
          Apply
        </Button>
      </div>
    </form>
  );
}
