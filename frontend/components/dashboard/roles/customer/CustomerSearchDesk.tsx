"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  ArrowRightIcon,
  Button,
  ButtonLink,
  DatePicker,
  HotelIcon,
  MapIcon,
  PenLineIcon,
  PlaneIcon,
  SearchCombobox,
  SearchIcon,
  SwapIcon,
} from "@/components/ui";
import type { CabinType } from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { usePersistedState } from "@/lib/use-persisted-state";
import {
  fetchAirportSuggestions,
  fetchHotelDestinationSuggestions,
  getCachedAirportMatches,
  getRecentSearches,
  saveRecentSearch,
  warmSearchCaches,
  type SearchSuggestion,
} from "@/lib/search-suggestions";

type SearchMode = "flights" | "hotels" | "itineraries";

const CABIN_OPTIONS: readonly CabinType[] = [
  "Economy",
  "Premium Economy",
  "Business",
  "First",
];

const SEARCH_MODES: readonly {
  value: SearchMode;
  label: string;
  hint: string;
  Icon: typeof PlaneIcon;
}[] = [
  {
    value: "flights",
    label: "Flights",
    hint: "Schedules shown in airport-local time",
    Icon: PlaneIcon,
  },
  {
    value: "hotels",
    label: "Hotels",
    hint: "Full stay totals & upfront policies",
    Icon: HotelIcon,
  },
  {
    value: "itineraries",
    label: "Itineraries",
    hint: "Day-by-day plans ready to clone",
    Icon: MapIcon,
  },
];

function getTodayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

interface StepperRowProps {
  label: string;
  sublabel?: string;
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
}

function StepperRow({
  label,
  sublabel,
  value,
  min,
  max,
  onChange,
}: StepperRowProps) {
  return (
    <div className="dash-stepper-row">
      <div>
        <div className="dash-stepper-label">{label}</div>
        {sublabel && <div className="dash-stepper-sublabel">{sublabel}</div>}
      </div>
      <div className="dash-stepper-controls">
        <button
          type="button"
          className="dash-stepper-btn"
          aria-label={`Decrease ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
        >
          −
        </button>
        <span className="dash-stepper-value tabular-val">{value}</span>
        <button
          type="button"
          className="dash-stepper-btn"
          aria-label={`Increase ${label.toLowerCase()}`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
        >
          +
        </button>
      </div>
    </div>
  );
}

export function CustomerSearchDesk() {
  const router = useRouter();
  const idPrefix = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const popoverRef = useRef<HTMLDivElement>(null);

  const [todayIso] = useState(getTodayIsoDate);
  const [mode, setMode] = usePersistedState<SearchMode>(
    "dashboard:search:mode",
    "flights",
  );
  const [popoverOpen, setPopoverOpen] = useState(false);

  // Flights state (persisted across Back/Forward navigation)
  const [origin, setOrigin] = usePersistedState("dashboard:search:origin", "");
  const [originId, setOriginId] = usePersistedState<string | undefined>(
    "dashboard:search:originId",
    undefined,
  );
  const [destination, setDestination] = usePersistedState(
    "dashboard:search:destination",
    "",
  );
  const [destinationId, setDestinationId] = usePersistedState<
    string | undefined
  >("dashboard:search:destinationId", undefined);
  const [destinationCity, setDestinationCity] = usePersistedState(
    "dashboard:search:destinationCity",
    "",
  );
  const [flightDate, setFlightDate] = usePersistedState(
    "dashboard:search:flightDate",
    "",
  );
  const [returnDate, setReturnDate] = usePersistedState(
    "dashboard:search:returnDate",
    "",
  );
  const [adults, setAdults] = usePersistedState("dashboard:search:adults", 1);
  const [children, setChildren] = usePersistedState(
    "dashboard:search:children",
    0,
  );
  const [cabin, setCabin] = usePersistedState<CabinType>(
    "dashboard:search:cabin",
    "Economy",
  );

  // Hotels state (persisted across Back/Forward navigation)
  const [hotelPlace, setHotelPlace] = usePersistedState(
    "dashboard:search:hotelPlace",
    "",
  );
  const [checkIn, setCheckIn] = usePersistedState(
    "dashboard:search:checkIn",
    "",
  );
  const [checkOut, setCheckOut] = usePersistedState(
    "dashboard:search:checkOut",
    "",
  );
  const [guests, setGuests] = usePersistedState("dashboard:search:guests", 2);
  const [rooms, setRooms] = usePersistedState("dashboard:search:rooms", 1);

  // Recent searches loaded lazily from localStorage on client
  const [recentByMode, setRecentByMode] = useState<{
    flights: SearchSuggestion[];
    hotels: SearchSuggestion[];
  }>(() => ({
    flights: getRecentSearches("flights"),
    hotels: getRecentSearches("hotels"),
  }));

  // Warm airport & country reference caches quietly after mount
  useEffect(() => {
    warmSearchCaches();
  }, []);

  // Dismiss guest/traveler stepper popover on outside click or Escape
  useEffect(() => {
    if (!popoverOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(event.target as Node)
      ) {
        setPopoverOpen(false);
      }
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setPopoverOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [popoverOpen]);

  const activeConfig =
    SEARCH_MODES.find((item) => item.value === mode) ?? SEARCH_MODES[0];

  /**
   * Carries destination and dates seamlessly across mode switches
   * (Shneiderman #8: Reduce short-term memory load).
   */
  const switchMode = (nextMode: SearchMode) => {
    if (nextMode === "hotels" && mode === "flights") {
      if (!hotelPlace.trim() && (destinationCity || destination.trim())) {
        setHotelPlace(destinationCity || destination.trim());
      }
      if (!checkIn && flightDate) setCheckIn(flightDate);
      if (!checkOut && returnDate) setCheckOut(returnDate);
    }
    setPopoverOpen(false);
    setMode(nextMode);
  };

  const handleSwapAirports = () => {
    setOrigin(destination);
    setDestination(origin);
    setOriginId(destinationId);
    setDestinationId(originId);
    setDestinationCity("");
  };

  const handleFlightDateChange = (value: string) => {
    setFlightDate(value);
    if (returnDate && value && returnDate < value) {
      setReturnDate("");
    }
  };

  const handleCheckInChange = (value: string) => {
    setCheckIn(value);
    if (checkOut && value && checkOut < value) {
      setCheckOut("");
    }
  };

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % SEARCH_MODES.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + SEARCH_MODES.length) % SEARCH_MODES.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = SEARCH_MODES.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const nextMode = SEARCH_MODES[nextIndex];
      if (nextMode) {
        switchMode(nextMode.value);
        tabRefs.current[nextIndex]?.focus();
      }
    }
  };

  const recordRecent = (
    scope: "flights" | "hotels",
    entry: Omit<SearchSuggestion, "group">,
  ) => {
    saveRecentSearch(scope, entry);
    setRecentByMode((prev) => ({
      ...prev,
      [scope]: getRecentSearches(scope),
    }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (mode === "flights") {
      const params = new URLSearchParams();
      if (origin.trim()) params.set("origin", origin.trim());
      if (originId) params.set("departureAirportId", originId);
      if (destination.trim()) {
        params.set("destination", destination.trim());
        recordRecent("flights", {
          id: destinationId ?? destination.trim(),
          label: destinationCity || destination.trim(),
          code: destination.trim().length <= 4 ? destination.trim().toUpperCase() : undefined,
          value: destination.trim(),
          cityName: destinationCity || destination.trim(),
          entityId: destinationId,
        });
      }
      if (destinationId) params.set("arrivalAirportId", destinationId);
      if (flightDate) params.set("date", flightDate);
      if (returnDate) params.set("returnDate", returnDate);
      if (adults > 1 || children > 0) {
        params.set("adults", String(adults));
        if (children > 0) params.set("children", String(children));
      }
      if (cabin !== "Economy") params.set("cabin", cabin);
      const query = params.toString();
      router.push(query ? `${ROUTES.flights}?${query}` : ROUTES.flights);
      return;
    }

    if (mode === "hotels") {
      const params = new URLSearchParams();
      if (hotelPlace.trim()) {
        params.set("q", hotelPlace.trim());
        recordRecent("hotels", {
          id: hotelPlace.trim().toLowerCase(),
          label: hotelPlace.trim(),
          sublabel: "Destination",
          value: hotelPlace.trim(),
          cityName: hotelPlace.trim(),
        });
      }
      if (checkIn) params.set("checkIn", checkIn);
      if (checkOut) params.set("checkOut", checkOut);
      params.set("guests", String(guests));
      if (rooms > 1) params.set("rooms", String(rooms));
      const query = params.toString();
      router.push(query ? `${ROUTES.hotels}?${query}` : ROUTES.hotels);
    }
  };

  const totalTravelers = adults + children;
  const flightSummary = `${totalTravelers} ${totalTravelers === 1 ? "traveler" : "travelers"} · ${cabin}`;
  const hotelSummary = `${guests} ${guests === 1 ? "guest" : "guests"} · ${rooms} ${rooms === 1 ? "room" : "rooms"}`;

  return (
    <div className="dash-search-card">
      <div className="dash-search-header">
        <div
          className="dash-search-tabs"
          role="tablist"
          aria-label="Search category"
        >
          {SEARCH_MODES.map(({ value, label, Icon }, index) => {
            const isSelected = mode === value;
            return (
              <button
                key={value}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                id={`${idPrefix}-tab-${value}`}
                type="button"
                role="tab"
                tabIndex={isSelected ? 0 : -1}
                aria-selected={isSelected}
                aria-controls={`${idPrefix}-panel`}
                className="dash-search-tab"
                onClick={() => switchMode(value)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
              >
                <Icon size={16} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <span className="dash-search-hint">{activeConfig.hint}</span>
      </div>

      <div
        id={`${idPrefix}-panel`}
        role="tabpanel"
        aria-labelledby={`${idPrefix}-tab-${mode}`}
        className="dash-search-body"
      >
        {mode === "itineraries" ? (
          <div className="dash-itinerary-desk">
            <div className="dash-itinerary-copy">
              <p className="dash-itinerary-lead">
                Plan a trip day by day with automatic currency conversion, or
                explore public itineraries ready to clone.
              </p>
            </div>

            <div className="dash-itinerary-actions">
              <ButtonLink href={ROUTES.myItineraries} variant="primary">
                <PenLineIcon size={15} />
                Create new itinerary
              </ButtonLink>
              <ButtonLink href={ROUTES.itineraries} variant="secondary">
                Browse public itineraries
                <ArrowRightIcon size={15} />
              </ButtonLink>
            </div>
          </div>
        ) : (
        <form
          role="search"
          aria-label={`Search ${mode}`}
          onSubmit={handleSubmit}
        >
          <div className="dash-search-fields" data-mode={mode}>
            {mode === "flights" && (
              <>
                <SearchCombobox
                  label="From"
                  placeholder="City or IATA (e.g. CAI)"
                  value={origin}
                  onValueChange={(val) => {
                    setOrigin(val);
                    setOriginId(undefined);
                  }}
                  onSelectSuggestion={(item) => {
                    setOriginId(item.entityId);
                  }}
                  getInstantSuggestions={getCachedAirportMatches}
                  loadSuggestions={fetchAirportSuggestions}
                  recentSuggestions={recentByMode.flights}
                />

                <Button
                  variant="icon"
                  className="dash-swap-btn"
                  aria-label="Swap departure and arrival"
                  title="Swap origin and destination"
                  onClick={handleSwapAirports}
                >
                  <SwapIcon size={15} />
                </Button>

                <SearchCombobox
                  label="To"
                  placeholder="City or IATA (e.g. LIS)"
                  value={destination}
                  onValueChange={(val) => {
                    setDestination(val);
                    setDestinationId(undefined);
                    setDestinationCity("");
                  }}
                  onSelectSuggestion={(item) => {
                    setDestinationId(item.entityId);
                    setDestinationCity(item.cityName ?? item.label);
                  }}
                  getInstantSuggestions={getCachedAirportMatches}
                  loadSuggestions={fetchAirportSuggestions}
                  recentSuggestions={recentByMode.flights}
                />

                <DatePicker
                  label="Departure"
                  placeholder="Departure date"
                  min={todayIso}
                  value={flightDate}
                  rangeStart={flightDate}
                  rangeEnd={returnDate}
                  onChange={handleFlightDateChange}
                />

                <DatePicker
                  label="Return (optional)"
                  placeholder="One-way"
                  min={flightDate || todayIso}
                  value={returnDate}
                  rangeStart={flightDate}
                  rangeEnd={returnDate}
                  onChange={setReturnDate}
                />

                <div ref={popoverRef} className="dash-stepper-anchor">
                  <span className="field-label">Travelers &amp; cabin</span>
                  <button
                    type="button"
                    className="input dash-stepper-trigger"
                    aria-expanded={popoverOpen}
                    aria-haspopup="dialog"
                    onClick={() => setPopoverOpen((prev) => !prev)}
                  >
                    <span className="truncate">{flightSummary}</span>
                  </button>

                  {popoverOpen && (
                    <div
                      role="dialog"
                      aria-label="Travelers and cabin options"
                      className="dash-stepper-popover"
                    >
                      <StepperRow
                        label="Adults"
                        sublabel="Age 12+"
                        value={adults}
                        min={1}
                        max={9}
                        onChange={setAdults}
                      />
                      <StepperRow
                        label="Children"
                        sublabel="Ages 2–11"
                        value={children}
                        min={0}
                        max={8}
                        onChange={setChildren}
                      />
                      <div className="dash-cabin-group">
                        <span className="dash-stepper-label">Cabin</span>
                        <div className="dash-cabin-pills">
                          {CABIN_OPTIONS.map((option) => (
                            <button
                              key={option}
                              type="button"
                              aria-pressed={cabin === option}
                              className="dash-cabin-pill"
                              onClick={() => setCabin(option)}
                            >
                              {option}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  className="dash-search-cta"
                >
                  <SearchIcon size={15} />
                  Search flights
                </Button>
              </>
            )}

            {mode === "hotels" && (
              <>
                <SearchCombobox
                  label="Destination"
                  placeholder="City or country (e.g. Santorini)"
                  value={hotelPlace}
                  onValueChange={setHotelPlace}
                  loadSuggestions={fetchHotelDestinationSuggestions}
                  recentSuggestions={recentByMode.hotels}
                />

                <DatePicker
                  label="Check-in"
                  placeholder="Check-in date"
                  min={todayIso}
                  value={checkIn}
                  rangeStart={checkIn}
                  rangeEnd={checkOut}
                  onChange={handleCheckInChange}
                />

                <DatePicker
                  label="Check-out"
                  placeholder="Check-out date"
                  min={checkIn || todayIso}
                  value={checkOut}
                  rangeStart={checkIn}
                  rangeEnd={checkOut}
                  onChange={setCheckOut}
                />

                <div ref={popoverRef} className="dash-stepper-anchor">
                  <span className="field-label">Guests &amp; rooms</span>
                  <button
                    type="button"
                    className="input dash-stepper-trigger"
                    aria-expanded={popoverOpen}
                    aria-haspopup="dialog"
                    onClick={() => setPopoverOpen((prev) => !prev)}
                  >
                    <span className="truncate">{hotelSummary}</span>
                  </button>

                  {popoverOpen && (
                    <div
                      role="dialog"
                      aria-label="Guests and rooms"
                      className="dash-stepper-popover"
                    >
                      <StepperRow
                        label="Guests"
                        value={guests}
                        min={1}
                        max={10}
                        onChange={setGuests}
                      />
                      <StepperRow
                        label="Rooms"
                        value={rooms}
                        min={1}
                        max={5}
                        onChange={setRooms}
                      />
                    </div>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  className="dash-search-cta"
                >
                  <SearchIcon size={15} />
                  Browse stays
                </Button>
              </>
            )}

          </div>
        </form>
        )}
      </div>
    </div>
  );
}
