"use client";

import { RefineFilters, type ActiveFilterChip } from "@/components/search/RefineFilters";
import { formatCents } from "@/lib/format";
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

interface FlightFilterOverrides {
  minPrice?: number;
  maxPrice?: number;
  cabin?: FlightSearchValues["cabin"];
  sortBy?: FlightSearchValues["sortBy"];
  sortOrder?: FlightSearchValues["sortOrder"];
}

export function FlightFilters({ search, initialPriceError }: FlightFiltersProps) {
  const href = (overrides: FlightFilterOverrides) => {
    let minPrice = search.minPrice;
    if ("minPrice" in overrides) {
      minPrice = overrides.minPrice;
    }
    let maxPrice = search.maxPrice;
    if ("maxPrice" in overrides) {
      maxPrice = overrides.maxPrice;
    }
    let cabin = search.cabin;
    if ("cabin" in overrides && overrides.cabin !== undefined) {
      cabin = overrides.cabin;
    }
    const query = serializeFlightSearchValues({
      ...search,
      minPrice,
      maxPrice,
      cabin,
      sortBy: overrides.sortBy ?? search.sortBy,
      sortOrder: overrides.sortOrder ?? search.sortOrder,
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

  const sortActive = search.sortBy !== defaults.sortBy || search.sortOrder !== defaults.sortOrder;
  const activeChips: ActiveFilterChip[] = [];
  if (search.minPrice !== undefined) {
    activeChips.push({
      key: "minPrice",
      label: `Min ${formatCents(search.minPrice)}`,
      removeHref: href({ minPrice: undefined }),
    });
  }
  if (search.maxPrice !== undefined) {
    activeChips.push({
      key: "maxPrice",
      label: `Max ${formatCents(search.maxPrice)}`,
      removeHref: href({ maxPrice: undefined }),
    });
  }
  if (search.cabin) {
    activeChips.push({
      key: "cabin",
      label: `Cabin: ${search.cabin}`,
      removeHref: href({ cabin: "" }),
    });
  }
  if (sortActive) {
    const sortKey = `${search.sortBy}-${search.sortOrder}`;
    const sortOption = SORT_OPTIONS.find((option) => option.value === sortKey);
    activeChips.push({
      key: "sortBy",
      label: sortOption?.label ?? sortKey,
      removeHref: href({ sortBy: defaults.sortBy, sortOrder: defaults.sortOrder }),
    });
  }

  return (
    <RefineFilters
      initial={{ ...search, sort: `${search.sortBy}-${search.sortOrder}` }}
      initialPriceError={initialPriceError}
      priceLabel="Cabin fare per passenger (USD)"
      sortOptions={SORT_OPTIONS}
      sortActive={sortActive}
      extraActive={Boolean(search.cabin)}
      activeChips={activeChips}
      note={note}
      clearHref={href({
        minPrice: defaults.minPrice,
        maxPrice: defaults.maxPrice,
        cabin: defaults.cabin,
        sortBy: defaults.sortBy,
        sortOrder: defaults.sortOrder,
      })}
      getHref={({ minPrice, maxPrice, sort }) => {
        const [sortBy, sortOrder] = sort.split("-") as [FlightSearchValues["sortBy"], FlightSearchValues["sortOrder"]];
        return href({ minPrice, maxPrice, sortBy, sortOrder });
      }}
    />
  );
}
