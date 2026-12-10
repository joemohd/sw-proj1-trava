"use client";

import {
  useCallback,
  useMemo,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  CABIN_TYPES,
  MAX_PASSENGERS_PER_BOOKING,
  type AirportItem,
  type CabinType,
  type FlightSortBy,
  type SortOrder,
} from "@/lib/api";
import {
  Button,
  DatePicker,
  FormField,
  Heading,
  SearchCombobox,
  SegmentedControl,
  Select,
} from "@/components/ui";
import type { SearchSuggestion } from "@/lib/search-suggestions";
import { ROUTES } from "@/lib/routes";
import {
  formatAirportChoice,
  type FlightSearchValues,
} from "./flight-search-helpers";

interface FlightSearchFormProps {
  airports: AirportItem[];
  initial: FlightSearchValues;
  airportError?: string | null;
}

type TripType = "one-way" | "round-trip";

function airportSuggestion(airport: AirportItem): SearchSuggestion {
  return {
    id: airport.id,
    entityId: airport.id,
    label: airport.name,
    value: airport.iataCode,
    code: airport.iataCode,
    sublabel: [airport.city?.name, airport.country?.name]
      .filter(Boolean)
      .join(", "),
    group: "Airports",
  };
}

function todayIso(timeZone?: string | null): string {
  const now = new Date();
  const dateParts = new Intl.DateTimeFormat("en-US", {
    timeZone: timeZone ?? "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) =>
    dateParts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function centsToDollars(cents: number | undefined): string {
  return cents === undefined ? "" : (cents / 100).toFixed(2).replace(/\.00$/, "");
}

function validPriceCents(value: string): number | undefined | null {
  if (!value.trim()) return undefined;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || !/^\d+(\.\d{1,2})?$/.test(value.trim())) {
    return null;
  }
  return Math.round(amount * 100);
}

const COUNT_OPTIONS = (min: number, max: number) =>
  Array.from({ length: max - min + 1 }, (_, index) => {
    const value = min + index;
    return { value: String(value), label: String(value) };
  });

export function FlightSearchForm({
  airports,
  initial,
  airportError,
}: FlightSearchFormProps) {
  // FLT-02/FLT-12/FLT-15: airport IDs, passenger mix, round trips, and cents-based filters stay in URL search state.
  const router = useRouter();
  const [tripType, setTripType] = useState<TripType>(
    initial.returnDate ? "round-trip" : "one-way",
  );
  const [departureAirportId, setDepartureAirportId] = useState(
    initial.departureAirportId,
  );
  const [arrivalAirportId, setArrivalAirportId] = useState(
    initial.arrivalAirportId,
  );
  const [departureValue, setDepartureValue] = useState(() => {
    const airport = airports.find((item) => item.id === initial.departureAirportId);
    return airport ? formatAirportChoice(airport) : "";
  });
  const [arrivalValue, setArrivalValue] = useState(() => {
    const airport = airports.find((item) => item.id === initial.arrivalAirportId);
    return airport ? formatAirportChoice(airport) : "";
  });
  const [departureDate, setDepartureDate] = useState(initial.departureDate);
  const [returnDate, setReturnDate] = useState(initial.returnDate);
  const [adults, setAdults] = useState(String(initial.adults));
  const [children, setChildren] = useState(String(initial.children));
  const [infants, setInfants] = useState(String(initial.infants));
  const [cabin, setCabin] = useState<CabinType | "">(initial.cabin);
  const [minPrice, setMinPrice] = useState(centsToDollars(initial.minPrice));
  const [maxPrice, setMaxPrice] = useState(centsToDollars(initial.maxPrice));
  const [sortBy, setSortBy] = useState<FlightSortBy>(initial.sortBy);
  const [sortOrder, setSortOrder] = useState<SortOrder>(initial.sortOrder);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();

  const suggestions = useMemo(() => airports.map(airportSuggestion), [airports]);
  const departureTimeZone = airports.find(
    (airport) => airport.id === departureAirportId,
  )?.timeZone;
  const departureDateMin = todayIso(departureTimeZone);
  const loadSuggestions = useCallback(
    async (query: string, signal: AbortSignal) => {
      if (signal.aborted) return [];
      const needle = query.trim().toLowerCase();
      return suggestions
        .filter((item) =>
          `${item.code ?? ""} ${item.label} ${item.sublabel ?? ""}`
            .toLowerCase()
            .includes(needle),
        )
        .slice(0, 7);
    },
    [suggestions],
  );
  const getInstantSuggestions = useCallback(
    (query: string) => {
      const needle = query.trim().toLowerCase();
      return suggestions
        .filter((item) =>
          `${item.code ?? ""} ${item.label} ${item.sublabel ?? ""}`
            .toLowerCase()
            .includes(needle),
        )
        .slice(0, 7);
    },
    [suggestions],
  );

  const setFieldError = (key: string, message: string) =>
    setErrors((previous) => ({ ...previous, [key]: message }));

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!departureAirportId) nextErrors.departureAirport = "Choose an airport from the list.";
    if (!arrivalAirportId) nextErrors.arrivalAirport = "Choose an airport from the list.";
    if (departureAirportId && departureAirportId === arrivalAirportId) {
      nextErrors.arrivalAirport = "Choose a different destination airport.";
    }
    if (!departureDate) nextErrors.departureDate = "Choose a departure date.";
    else if (departureDate < departureDateMin) {
      nextErrors.departureDate = "Departure date cannot be in the past.";
    }
    if (tripType === "round-trip" && !returnDate) {
      nextErrors.returnDate = "Choose a return date.";
    } else if (tripType === "round-trip" && returnDate < departureDate) {
      nextErrors.returnDate = "Return date must be on or after departure.";
    }

    const adultCount = Number(adults);
    const childCount = Number(children);
    const infantCount = Number(infants);
    if (adultCount < 1) nextErrors.adults = "At least one adult is required.";
    if (infantCount > adultCount) {
      nextErrors.infants = "Infants cannot outnumber adults.";
    }
    if (adultCount + childCount + infantCount > MAX_PASSENGERS_PER_BOOKING) {
      nextErrors.passengers = `A booking can include up to ${MAX_PASSENGERS_PER_BOOKING} passengers.`;
    }

    const minCents = validPriceCents(minPrice);
    const maxCents = validPriceCents(maxPrice);
    if (minCents === null) nextErrors.minPrice = "Enter a valid USD amount.";
    if (maxCents === null) nextErrors.maxPrice = "Enter a valid USD amount.";
    if (
      typeof minCents === "number" &&
      typeof maxCents === "number" &&
      minCents > maxCents
    ) {
      nextErrors.priceRange = "Minimum price must not exceed maximum price.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const params = new URLSearchParams({
      departureAirportId,
      arrivalAirportId,
      departureDate,
      adults,
      children,
      infants,
      sortBy,
      sortOrder,
      page: "1",
    });
    if (tripType === "round-trip" && returnDate) {
      params.set("returnDate", returnDate);
    }
    if (cabin) params.set("cabin", cabin);
    if (minCents !== undefined) params.set("minPrice", String(minCents));
    if (maxCents !== undefined) params.set("maxPrice", String(maxCents));
    startTransition(() => {
      router.push(`${ROUTES.flights}?${params.toString()}`);
    });
  };

  return (
    <form className="flight-search-form" onSubmit={handleSubmit} noValidate>
      <div className="flight-search-heading">
        <div>
          <p className="eyebrow">Plan the route</p>
          <Heading as="h2" scale="h3">Flight search</Heading>
        </div>
        {airportError && (
          <p className="flight-error-inline" role="alert">{airportError}</p>
        )}
        <SegmentedControl
          label="Trip type"
          value={tripType}
          onChange={setTripType}
          options={[
            { value: "one-way", label: "One-way" },
            { value: "round-trip", label: "Round-trip" },
          ]}
        />
      </div>

      <div className="flight-route-fields">
        <SearchCombobox
          label="From"
          value={departureValue}
          onValueChange={(value) => {
            setDepartureValue(value);
            setDepartureAirportId("");
            setFieldError("departureAirport", "");
          }}
          onSelectSuggestion={(item) => {
            setDepartureAirportId(item.entityId ?? "");
            const airport = airports.find((candidate) => candidate.id === item.entityId);
            if (airport) setDepartureValue(formatAirportChoice(airport));
            setFieldError("departureAirport", "");
          }}
          loadSuggestions={loadSuggestions}
          getInstantSuggestions={getInstantSuggestions}
          placeholder="Search airport or city"
          className={errors.departureAirport ? "is-invalid" : undefined}
        />
        {errors.departureAirport && (
          <p className="flight-field-error" role="alert">{errors.departureAirport}</p>
        )}

        <SearchCombobox
          label="To"
          value={arrivalValue}
          onValueChange={(value) => {
            setArrivalValue(value);
            setArrivalAirportId("");
            setFieldError("arrivalAirport", "");
          }}
          onSelectSuggestion={(item) => {
            setArrivalAirportId(item.entityId ?? "");
            const airport = airports.find((candidate) => candidate.id === item.entityId);
            if (airport) setArrivalValue(formatAirportChoice(airport));
            setFieldError("arrivalAirport", "");
          }}
          loadSuggestions={loadSuggestions}
          getInstantSuggestions={getInstantSuggestions}
          placeholder="Search airport or city"
          className={errors.arrivalAirport ? "is-invalid" : undefined}
        />
        {errors.arrivalAirport && (
          <p className="flight-field-error" role="alert">{errors.arrivalAirport}</p>
        )}
      </div>

      <div className="flight-search-fields">
        <DatePicker
          label="Departure"
          value={departureDate}
          onChange={(value) => {
            setDepartureDate(value);
            setFieldError("departureDate", "");
          }}
          min={departureDateMin}
          error={errors.departureDate}
          clearable={false}
        />
        {tripType === "round-trip" && (
          <DatePicker
            label="Return"
            value={returnDate}
            onChange={(value) => {
              setReturnDate(value);
              setFieldError("returnDate", "");
            }}
            min={departureDate || departureDateMin}
            error={errors.returnDate}
            clearable={false}
          />
        )}
        <Select
          label="Adults"
          value={adults}
          onChange={(event) => setAdults(event.target.value)}
          options={COUNT_OPTIONS(1, MAX_PASSENGERS_PER_BOOKING)}
        />
        <Select
          label="Children"
          value={children}
          onChange={(event) => setChildren(event.target.value)}
          options={COUNT_OPTIONS(0, MAX_PASSENGERS_PER_BOOKING - 1)}
        />
        <Select
          label="Infants"
          value={infants}
          onChange={(event) => setInfants(event.target.value)}
          options={COUNT_OPTIONS(0, MAX_PASSENGERS_PER_BOOKING)}
          error={errors.infants}
        />
        <Select
          label="Cabin class"
          value={cabin}
          onChange={(event) => setCabin(event.target.value as CabinType | "")}
          options={[
            { value: "", label: "Any cabin" },
            ...CABIN_TYPES.map((value) => ({ value, label: value })),
          ]}
        />
      </div>
      {errors.passengers && (
        <p className="flight-field-error" role="alert">{errors.passengers}</p>
      )}

      <div className="flight-filter-row">
        <div className="flight-price-filters">
          <FormField
            label="Minimum cabin seat fare per passenger (USD)"
            htmlFor="flight-min-price"
            error={errors.minPrice}
          >
            <input
              id="flight-min-price"
              className="input tabular-val"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={minPrice}
              onChange={(event) => setMinPrice(event.target.value)}
            />
          </FormField>
          <FormField
            label="Maximum cabin seat fare per passenger (USD)"
            htmlFor="flight-max-price"
            error={errors.maxPrice}
          >
            <input
              id="flight-max-price"
              className="input tabular-val"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={maxPrice}
              onChange={(event) => setMaxPrice(event.target.value)}
            />
          </FormField>
        </div>
        <div className="flight-sort-fields">
          <Select
            label="Sort by"
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as FlightSortBy)}
            options={[
              { value: "departureTime", label: "Departure time" },
              { value: "price", label: "Price" },
              { value: "duration", label: "Duration" },
            ]}
          />
          <FormField label="Direction">
            <button
              type="button"
              className="flight-sort-order"
              aria-label={`Sort ${sortOrder === "asc" ? "ascending" : "descending"}`}
              onClick={() => setSortOrder(sortOrder === "asc" ? "desc" : "asc")}
            >
              {sortOrder === "asc" ? "Ascending ↑" : "Descending ↓"}
            </button>
          </FormField>
        </div>
      </div>
      {errors.priceRange && (
        <p className="flight-field-error" role="alert">{errors.priceRange}</p>
      )}

      <div className="flight-search-submit">
        <Button type="submit" disabled={isPending || airports.length === 0}>
          {isPending ? "Searching" : "Search flights"}
        </Button>
        {airports.length === 0 && (
          <p className="meta-text">Airport choices are unavailable right now</p>
        )}
      </div>
    </form>
  );
}
