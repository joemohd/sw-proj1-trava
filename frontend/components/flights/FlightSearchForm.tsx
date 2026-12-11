"use client";

import {
  useCallback,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  CABIN_TYPES,
  MAX_PASSENGERS_PER_BOOKING,
  type AirportItem,
  type CabinType,
} from "@/lib/api";
import {
  Button,
  DatePicker,
  SearchCombobox,
  SearchIcon,
  SwapIcon,
} from "@/components/ui";
import { getRecentSearches, saveRecentSearch, type SearchSuggestion } from "@/lib/search-suggestions";
import { useLiveSearch } from "@/lib/use-live-search";
import { usePersistedState } from "@/lib/use-persisted-state";
import { PartyPopover, PartyStepper } from "@/components/search/PartyPopover";
import "@/components/search/trip-search.css";
import { ROUTES } from "@/lib/routes";
import {
  readFlightSearchValues,
  serializeFlightSearchValues,
  type FlightSearchValues,
} from "./flight-search-helpers";

interface FlightSearchFormProps {
  airports: AirportItem[];
  initial: FlightSearchValues;
  draftPrefix?: string;
}

const SEARCH_DEFAULTS = readFlightSearchValues({});
const CABIN_OPTIONS = ["", ...CABIN_TYPES] as const;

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

export function FlightSearchForm({
  airports,
  initial,
  draftPrefix,
}: FlightSearchFormProps) {
  const draft = (key: string): string | undefined => {
    if (draftPrefix) {
      return `${draftPrefix}:${key}`;
    }
    return undefined;
  };
  const [departureAirportId, setDepartureAirportId] = usePersistedState(draft("originId"), initial.departureAirportId);
  const [arrivalAirportId, setArrivalAirportId] = usePersistedState(draft("destinationId"), initial.arrivalAirportId);
  const [departureValue, setDepartureValue] = usePersistedState(draft("origin"), "");
  const [arrivalValue, setArrivalValue] = usePersistedState(draft("destination"), "");
  const [departureDate, setDepartureDate] = usePersistedState(draft("flightDate"), initial.departureDate);
  const [returnDate, setReturnDate] = usePersistedState(draft("returnDate"), initial.returnDate);
  const [adults, setAdults] = usePersistedState(draft("adults"), initial.adults);
  const [children, setChildren] = usePersistedState(draft("children"), initial.children);
  const [infants, setInfants] = usePersistedState(draft("infants"), initial.infants);
  const [cabin, setCabin] = usePersistedState<CabinType | "">(draft("cabin"), initial.cabin);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const initialKey = JSON.stringify([
    initial.departureAirportId,
    initial.arrivalAirportId,
    initial.departureDate,
    initial.returnDate,
    initial.adults,
    initial.children,
    initial.infants,
    initial.cabin,
  ]);
  const [syncedInitialKey, setSyncedInitialKey] = useState(initialKey);
  const localKey = JSON.stringify([
    departureAirportId,
    arrivalAirportId,
    departureDate,
    returnDate,
    adults,
    children,
    infants,
    cabin,
  ]);

  if (!draftPrefix && syncedInitialKey !== initialKey) {
    setSyncedInitialKey(initialKey);
    if (initialKey !== localKey) {
      setDepartureAirportId(initial.departureAirportId);
      setArrivalAirportId(initial.arrivalAirportId);
      setDepartureValue("");
      setArrivalValue("");
      setDepartureDate(initial.departureDate);
      setReturnDate(initial.returnDate);
      setAdults(initial.adults);
      setChildren(initial.children);
      setInfants(initial.infants);
      setCabin(initial.cabin);
      setErrors({});
    }
  }

  const [recent, setRecent] = useState(() => getRecentSearches("flights"));
  const suggestions = useMemo(() => airports.map(airportSuggestion), [airports]);
  const recentAirports = recent.filter((item) => airports.some((airport) => airport.id === item.entityId));
  const departureAirport = airports.find((airport) => airport.id === departureAirportId);
  const arrivalAirport = airports.find((airport) => airport.id === arrivalAirportId);
  const departureDateMin = todayIso(departureAirport?.timeZone);
  const passengers = adults + children + infants;
  let travelerNoun = "travelers";
  if (passengers === 1) {
    travelerNoun = "traveler";
  }
  const partySummary = `${passengers} ${travelerNoun} · ${cabin || "Any cabin"}`;
  const getInstantSuggestions = useCallback(
    (query: string) => {
      const terms = query.trim().toLowerCase().split(/[\s·,]+/);
      return suggestions
        .filter((item) => {
          const text = `${item.code ?? ""} ${item.label} ${item.sublabel ?? ""}`.toLowerCase();
          return terms.every((term) => text.includes(term));
        })
        .slice(0, 7);
    },
    [suggestions],
  );

  const loadSuggestions = useCallback(
    async (query: string, signal: AbortSignal) => {
      if (signal.aborted) {
        return [];
      }
      return getInstantSuggestions(query);
    },
    [getInstantSuggestions],
  );

  const handleSwapAirports = () => {
    setDepartureAirportId(arrivalAirportId);
    setArrivalAirportId(departureAirportId);
    setDepartureValue(arrivalValue);
    setArrivalValue(departureValue);
    setErrors((previous) => ({ ...previous, departureAirport: "", arrivalAirport: "", departureDate: "" }));
  };

  const setFieldError = (key: string, message: string) =>
    setErrors((previous) => ({ ...previous, [key]: message }));

  const nextErrors: Record<string, string> = {};
  if (!departureAirport) {
    nextErrors.departureAirport = "Choose an airport from the list.";
  }
  if (!arrivalAirport) {
    nextErrors.arrivalAirport = "Choose an airport from the list.";
  }
  if (departureAirportId && departureAirportId === arrivalAirportId) {
    nextErrors.arrivalAirport = "Choose a different destination airport.";
  }
  if (!departureDate) {
    nextErrors.departureDate = "Choose a departure date.";
  }
  else if (departureDate < departureDateMin) {
    nextErrors.departureDate = "Departure date cannot be in the past.";
  }
  if (returnDate && returnDate < departureDate) {
    nextErrors.returnDate = "Return date must be on or after departure.";
  }

  if (adults < 1) {
    nextErrors.adults = "At least one adult is required.";
  }
  if (infants > adults) {
    nextErrors.infants = "Infants cannot outnumber adults.";
  }
  if (passengers > MAX_PASSENGERS_PER_BOOKING) {
    nextErrors.passengers = `A booking can include up to ${MAX_PASSENGERS_PER_BOOKING} passengers.`;
  }

  const params = serializeFlightSearchValues({
    ...SEARCH_DEFAULTS,
    minPrice: initial.minPrice,
    maxPrice: initial.maxPrice,
    sortBy: initial.sortBy,
    sortOrder: initial.sortOrder,
    departureAirportId,
    arrivalAirportId,
    departureDate,
    returnDate,
    adults,
    children,
    infants,
    cabin,
  });
  const href = `${ROUTES.flights}?${params}`;
  const changed = (
    departureAirportId !== initial.departureAirportId || arrivalAirportId !== initial.arrivalAirportId ||
    departureDate !== initial.departureDate || returnDate !== initial.returnDate ||
    adults !== initial.adults || children !== initial.children || infants !== initial.infants || cabin !== initial.cabin
  );
  const valid = !Object.keys(nextErrors).length;
  const canAutoSearch = valid && changed && !draftPrefix;
  let autoSearchHref: string | null = null;
  if (canAutoSearch) {
    autoSearchHref = href;
  }
  const { isPending, submit } = useLiveSearch(autoSearchHref);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrors(nextErrors);
    if (!valid || !arrivalAirport) {
      return;
    }
    saveRecentSearch("flights", airportSuggestion(arrivalAirport));
    setRecent(getRecentSearches("flights"));
    submit(href, Boolean(draftPrefix));
  };

  let formId: string | undefined = "flight-search";
  if (draftPrefix) {
    formId = undefined;
  }

  let returnDateMin = departureDateMin;
  if (departureDate >= departureDateMin) {
    returnDateMin = departureDate;
  }

  let submitStatus: "pending" | "idle" = "idle";
  if (isPending) {
    submitStatus = "pending";
  }

  let statusMessage: ReactNode = null;
  if (isPending) {
    statusMessage = <p className="meta-text" role="status">Updating flights…</p>;
  } else if (!draftPrefix && changed && !valid && airports.length > 0) {
    statusMessage = <p className="meta-text" role="status">Previous results remain until you choose a valid route and dates.</p>;
  }

  return (
    <form id={formId} className="trip-search" role="search" aria-label="Search flights" onSubmit={handleSubmit} noValidate>
      <div className="trip-search-fields is-flight">
        <SearchCombobox
          label="From"
          value={departureAirport?.iataCode ?? departureValue}
          onValueChange={(value) => {
            setDepartureValue(value);
            setDepartureAirportId("");
            setFieldError("departureAirport", "");
          }}
          onSelectSuggestion={(item) => {
            setDepartureAirportId(item.entityId ?? "");
            setFieldError("departureAirport", "");
          }}
          loadSuggestions={loadSuggestions}
          getInstantSuggestions={getInstantSuggestions}
          placeholder="City or IATA (e.g. CAI)"
          recentSuggestions={recentAirports}
          error={errors.departureAirport}
          requireSelection
        />

        <Button
          variant="icon"
          className="trip-search-swap"
          aria-label="Swap departure and arrival airports"
          title="Swap departure and arrival airports"
          onClick={handleSwapAirports}
          disabled={!departureValue && !arrivalValue && !departureAirport && !arrivalAirport}
        >
          <SwapIcon size={16} />
        </Button>

        <SearchCombobox
          label="To"
          value={arrivalAirport?.iataCode ?? arrivalValue}
          onValueChange={(value) => {
            setArrivalValue(value);
            setArrivalAirportId("");
            setFieldError("arrivalAirport", "");
          }}
          onSelectSuggestion={(item) => {
            setArrivalAirportId(item.entityId ?? "");
            setFieldError("arrivalAirport", "");
          }}
          loadSuggestions={loadSuggestions}
          getInstantSuggestions={getInstantSuggestions}
          placeholder="City or IATA (e.g. LIS)"
          recentSuggestions={recentAirports}
          error={errors.arrivalAirport}
          requireSelection
        />

        <DatePicker
          label="Departure"
          placeholder="Departure date"
          fieldClassName="trip-search-departure"
          value={departureDate}
          onChange={(value) => {
            setDepartureDate(value);
            setFieldError("departureDate", "");
            if (returnDate && returnDate < value) {
              setReturnDate("");
              setFieldError("returnDate", "");
            }
          }}
          min={departureDateMin}
          rangeStart={departureDate}
          rangeEnd={returnDate}
          error={errors.departureDate}
          clearable={false}
        />

        <DatePicker
          label="Return (optional)"
          placeholder="One-way"
          value={returnDate}
          onChange={(value) => {
            setReturnDate(value);
            setFieldError("returnDate", "");
          }}
          min={returnDateMin}
          rangeStart={departureDate}
          rangeEnd={returnDate}
          error={errors.returnDate}
        />

        <PartyPopover
          label="Travelers & cabin"
          summary={partySummary}
          error={errors.adults || errors.infants || errors.passengers}
        >
          <PartyStepper
            label="Adults"
            hint="Age 12+"
            value={adults}
            min={Math.max(1, infants)}
            max={MAX_PASSENGERS_PER_BOOKING - children - infants}
            onChange={(count) => {
              setAdults(count);
              setErrors((previous) => ({ ...previous, adults: "", infants: "", passengers: "" }));
            }}
          />
          <PartyStepper
            label="Children"
            hint="Ages 2–11"
            value={children}
            min={0}
            max={MAX_PASSENGERS_PER_BOOKING - adults - infants}
            onChange={(count) => {
              setChildren(count);
              setFieldError("passengers", "");
            }}
          />
          <PartyStepper
            label="Infants"
            hint="Under 2"
            value={infants}
            min={0}
            max={Math.min(adults, MAX_PASSENGERS_PER_BOOKING - adults - children)}
            onChange={(count) => {
              setInfants(count);
              setErrors((previous) => ({ ...previous, infants: "", passengers: "" }));
            }}
          />
          <div className="trip-cabin-group" role="group" aria-label="Cabin class">
            <span className="trip-stepper-label">Cabin class</span>
            <div className="trip-cabin-pills">
              {CABIN_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  className="trip-cabin-pill"
                  aria-pressed={cabin === option}
                  onClick={() => setCabin(option)}
                >
                  {option || "Any cabin"}
                </button>
              ))}
            </div>
          </div>
        </PartyPopover>

        <Button
          type="submit"
          className="trip-search-submit"
          disabled={airports.length === 0}
          status={submitStatus}
          pendingLabel="Searching"
        >
          <SearchIcon size={15} />
          Search flights
        </Button>
      </div>
      {statusMessage}
      {airports.length === 0 && (
        <p className="meta-text" role="status">Airport choices are unavailable right now.</p>
      )}
    </form>
  );
}
