"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { FlightSearchForm } from "@/components/flights/FlightSearchForm";
import { readFlightSearchValues } from "@/components/flights/flight-search-helpers";
import { HotelSearchForm } from "@/components/hotels/HotelSearchForm";
import { ArrowRightIcon, Button, ButtonLink, HotelIcon, MapIcon, PenLineIcon, PlaneIcon, SkeletonBlock } from "@/components/ui";
import { ApiError, listAllAirports, type AirportItem } from "@/lib/api";
import { parseHotelSearchParams } from "@/lib/hotels/search-params";
import { ROUTES } from "@/lib/routes";
import { readUiState, writeUiState } from "@/lib/session-cache";
import { usePersistedState } from "@/lib/use-persisted-state";

type SearchMode = "flights" | "hotels" | "itineraries";

const DRAFT_PREFIX = "dashboard:search";
const INITIAL_FLIGHT_SEARCH = readFlightSearchValues({});
const INITIAL_HOTEL_SEARCH = parseHotelSearchParams({});

const SEARCH_MODES = [
  { value: "flights", label: "Flights", hint: "Schedules shown in airport-local time", Icon: PlaneIcon },
  { value: "hotels", label: "Hotels", hint: "Full stay totals & upfront policies", Icon: HotelIcon },
  { value: "itineraries", label: "Itineraries", hint: "Day-by-day plans ready to clone", Icon: MapIcon },
] as const;

interface AirportResultSuccess {
  airports: AirportItem[];
  error?: never;
}

interface AirportResultError {
  airports?: never;
  error: string;
}

type AirportResult = AirportResultSuccess | AirportResultError;

function carryFlightIntoHotelDraft(airports: AirportItem[]) {
  const arrivalId = readUiState(`${DRAFT_PREFIX}:destinationId`, "");
  const place = airports.find((airport) => airport.id === arrivalId)?.city?.name;
  const departure = readUiState(`${DRAFT_PREFIX}:flightDate`, "");
  const returnDate = readUiState(`${DRAFT_PREFIX}:returnDate`, "");
  const checkIn = readUiState(`${DRAFT_PREFIX}:checkIn`, "") || departure;

  if (place && !readUiState(`${DRAFT_PREFIX}:hotelPlace`, "")) {
    writeUiState(`${DRAFT_PREFIX}:hotelPlace`, place);
  }
  if (checkIn) {
    writeUiState(`${DRAFT_PREFIX}:checkIn`, checkIn);
  }
  if (returnDate > checkIn && !readUiState(`${DRAFT_PREFIX}:checkOut`, "")) {
    writeUiState(`${DRAFT_PREFIX}:checkOut`, returnDate);
  }
}

interface SearchFormLoadingProps {
  label: string;
}

function SearchFormLoading({ label }: SearchFormLoadingProps) {
  return (
    <div role="status" aria-busy="true">
      <span className="visually-hidden">{label}</span>
      <SkeletonBlock className="skeleton-block-md" />
    </div>
  );
}

export function CustomerSearchDesk() {
  const idPrefix = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [mode, setMode] = usePersistedState<SearchMode>(`${DRAFT_PREFIX}:mode`, "flights");
  const [airportResult, setAirportResult] = useState<AirportResult | null>(null);
  const loadAirports = mode === "flights" && !airportResult;

  useEffect(() => {
    if (!loadAirports) {
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;

    listAllAirports({ signal })
      .then((airports) => {
        if (!signal.aborted) {
          setAirportResult({ airports });
        }
      })
      .catch((error: unknown) => {
        if (signal.aborted) {
          return;
        }
        let message: string | undefined;
        if (error instanceof ApiError) {
          message = error.messages[0];
        }
        setAirportResult({ error: message || "Airport choices could not be loaded." });
      });

    return () => controller.abort();
  }, [loadAirports]);

  const activeConfig = SEARCH_MODES.find((item) => item.value === mode) ?? SEARCH_MODES[0];

  const switchMode = (nextMode: SearchMode) => {
    if (nextMode === "hotels" && mode === "flights") {
      carryFlightIntoHotelDraft(airportResult?.airports ?? []);
    }
    setMode(nextMode);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % SEARCH_MODES.length;
    }
    else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + SEARCH_MODES.length) % SEARCH_MODES.length;
    }
    else if (event.key === "Home") {
      nextIndex = 0;
    }
    else if (event.key === "End") {
      nextIndex = SEARCH_MODES.length - 1;
    }
    else {
      return;
    }

    event.preventDefault();
    switchMode(SEARCH_MODES[nextIndex].value);
    tabRefs.current[nextIndex]?.focus();
  };

  const tabId = (value: SearchMode) => `${idPrefix}-tab-${value}`;
  const panelId = (value: SearchMode) => `${idPrefix}-panel-${value}`;

  let flightPanelContent: ReactNode = null;
  if (mode === "flights") {
    if (airportResult?.airports) {
      flightPanelContent = (
        <FlightSearchForm
          airports={airportResult.airports}
          initial={INITIAL_FLIGHT_SEARCH}
          draftPrefix={DRAFT_PREFIX}
        />
      );
    } else if (airportResult?.error) {
      flightPanelContent = (
        <div className="dash-search-notice" role="alert">
          <p>{airportResult.error}</p>
          <Button type="button" variant="secondary" size="sm" onClick={() => setAirportResult(null)}>
            Try again
          </Button>
        </div>
      );
    } else {
      flightPanelContent = <SearchFormLoading label="Loading airport choices" />;
    }
  }

  return (
    <div className="dash-search-card">
      <div className="dash-search-header">
        <div className="dash-search-tabs" role="tablist" aria-label="Search category">
          {SEARCH_MODES.map(({ value, label, Icon }, index) => {
            let tabIndex = -1;
            if (mode === value) {
              tabIndex = 0;
            }
            return (
              <button
                key={value}
                ref={(element) => { tabRefs.current[index] = element; }}
                id={tabId(value)}
                type="button"
                role="tab"
                tabIndex={tabIndex}
                aria-selected={mode === value}
                aria-controls={panelId(value)}
                className="dash-search-tab"
                onClick={() => switchMode(value)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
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
        id={panelId("flights")}
        role="tabpanel"
        aria-labelledby={tabId("flights")}
        className="dash-search-body"
        hidden={mode !== "flights"}
      >
        {flightPanelContent}
      </div>
      <div
        id={panelId("hotels")}
        role="tabpanel"
        aria-labelledby={tabId("hotels")}
        className="dash-search-body"
        hidden={mode !== "hotels"}
      >
        {mode === "hotels" && <HotelSearchForm criteria={INITIAL_HOTEL_SEARCH} draftPrefix={DRAFT_PREFIX} />}
      </div>
      <div
        id={panelId("itineraries")}
        role="tabpanel"
        aria-labelledby={tabId("itineraries")}
        className="dash-search-body"
        hidden={mode !== "itineraries"}
      >
        {mode === "itineraries" && (
          <div className="dash-itinerary-desk">
            <p className="dash-itinerary-lead">
              Plan a trip day by day with automatic currency conversion, or explore public
              itineraries ready to clone.
            </p>
            <div className="dash-itinerary-actions">
              <ButtonLink href={ROUTES.newItinerary} variant="primary">
                <PenLineIcon size={15} />
                Create new itinerary
              </ButtonLink>
              <ButtonLink href={ROUTES.itineraries} variant="secondary">
                Browse public itineraries
                <ArrowRightIcon size={15} />
              </ButtonLink>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
