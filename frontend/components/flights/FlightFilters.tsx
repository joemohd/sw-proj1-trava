"use client";

import { RefineFilters } from "@/components/search/RefineFilters";
import { ROUTES } from "@/lib/routes";
import { readFlightSearchValues, serializeFlightSearchValues, type FlightSearchValues } from "./flight-search-helpers";

const defaults = readFlightSearchValues({});
const SORT_OPTIONS = [
  { value: "departureTime-asc", label: "Departure: earliest first" },
  { value: "departureTime-desc", label: "Departure: latest first" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "duration-asc", label: "Duration: shortest first" },
  { value: "duration-desc", label: "Duration: longest first" },
];

export interface FlightFiltersProps {
  search: FlightSearchValues;
  initialPriceError?: string;
}

export function FlightFilters({ search, initialPriceError }: FlightFiltersProps) {
  const href = ({ minPrice, maxPrice, sortBy, sortOrder }: Pick<FlightSearchValues, "minPrice" | "maxPrice" | "sortBy" | "sortOrder">) => {
    const query = serializeFlightSearchValues({
      ...search,
      minPrice,
      maxPrice,
      sortBy,
      sortOrder,
      page: 1,
      selectedOutboundId: "",
      selectedOutboundCabin: "",
      selectedOutboundPage: 1,
    });
    return `${ROUTES.flights}?${query}`;
  };

  let note: string | undefined;
  if (search.selectedOutboundId) {
    note = "Changing filters restarts outbound selection.";
  }

  return (
    <RefineFilters
      initial={{ ...search, sort: `${search.sortBy}-${search.sortOrder}` }}
      initialPriceError={initialPriceError}
      priceLabel="Cabin fare per passenger (USD)"
      sortOptions={SORT_OPTIONS}
      sortActive={search.sortBy !== defaults.sortBy || search.sortOrder !== defaults.sortOrder}
      note={note}
      clearHref={href(defaults)}
      getHref={({ minPrice, maxPrice, sort }) => {
        const [sortBy, sortOrder] = sort.split("-") as [FlightSearchValues["sortBy"], FlightSearchValues["sortOrder"]];
        return href({ minPrice, maxPrice, sortBy, sortOrder });
      }}
    />
  );
}
