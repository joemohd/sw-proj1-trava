"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { PartyStepper } from "@/components/search/PartyPopover";
import "@/components/search/trip-search.css";
import {
  Button,
  ButtonLink,
  DatePicker,
  Dialog,
  SegmentedControl,
  Select,
  SkeletonLine,
} from "@/components/ui";
import {
  CABIN_TYPES,
  getItineraryFlightSearch,
  listAllAirports,
  MAX_PASSENGERS_PER_BOOKING,
  searchFlights,
  type AirportItem,
  type FlightSearchItem,
  type ItineraryDetail,
  type ItineraryFlightSearch,
  type ItineraryTripType,
  type SearchFlightsParams,
  type SearchFlightsResponse,
} from "@/lib/api";
import {
  formatCents,
  formatDuration,
  parseDateOnlyUtc,
  parseLocalTime,
} from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { buildQueryHref } from "@/lib/query";
import { describeApiError, formatDayDate } from "../itinerary-helpers";

interface FlightCriteria {
  origin: string;
  tripType: ItineraryTripType;
  outboundDate: string;
  returnDate: string;
  adults: number;
  children: number;
  infants: number;
  cabinClass: string;
}

type CriteriaErrors = Partial<Record<keyof FlightCriteria, string>>;

interface DestinationResult {
  airportId: string;
  label: string;
  query: Record<string, string | number>;
  response: SearchFlightsResponse | null;
  error: string | null;
}

const RESULTS_PER_LEG = 5;

function todayLocalIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function computeDayOffset(departureDate: string, arrivalDate: string): string | null {
  if (!departureDate || !arrivalDate || arrivalDate <= departureDate) {
    return null;
  }
  const depUtc = parseDateOnlyUtc(departureDate);
  const arrUtc = parseDateOnlyUtc(arrivalDate);
  if (!depUtc || !arrUtc) {
    return null;
  }
  const diffDays = Math.round((arrUtc.getTime() - depUtc.getTime()) / 86_400_000);
  if (diffDays > 0) {
    return `+${diffDays}`;
  }
  return null;
}

function formatTravelerCount(count: number): string {
  let unit = "travelers";
  if (count === 1) {
    unit = "traveler";
  }
  return `${count} ${unit}`;
}

function validateCriteria(criteria: FlightCriteria, today: string): CriteriaErrors {
  const errors: CriteriaErrors = {};
  if (!criteria.origin) {
    errors.origin = "Choose the airport you fly from.";
  }
  if (!criteria.outboundDate) {
    errors.outboundDate = "Choose a departure date.";
  } else if (criteria.outboundDate < today) {
    errors.outboundDate = "Departure date cannot be in the past.";
  }
  if (criteria.tripType === "round-trip") {
    if (!criteria.returnDate) {
      errors.returnDate = "Choose a return date.";
    } else if (criteria.outboundDate && criteria.returnDate < criteria.outboundDate) {
      errors.returnDate = "The return date cannot be before the departure date.";
    }
  }
  if (!Number.isInteger(criteria.adults) || criteria.adults < 1) {
    errors.adults = "At least 1 adult.";
  }
  if (!Number.isInteger(criteria.children) || criteria.children < 0) {
    errors.children = "Enter 0 or more.";
  }
  if (!Number.isInteger(criteria.infants) || criteria.infants < 0) {
    errors.infants = "Enter 0 or more.";
  } else if (criteria.infants > criteria.adults) {
    errors.infants = "Each infant must travel with an adult.";
  }
  return errors;
}

interface FlightLegProps {
  title: string;
  flights: FlightSearchItem[];
  totalCount?: number;
}

function FlightLeg({ title, flights, totalCount }: FlightLegProps) {
  const visibleFlights = flights.slice(0, RESULTS_PER_LEG);
  const effectiveTotal = Math.max(flights.length, totalCount ?? flights.length);
  const isTruncated = effectiveTotal > visibleFlights.length;

  let content: ReactNode;
  if (flights.length === 0) {
    content = <p className="itn-empty-line">No flights on this date.</p>;
  } else {
    content = (
      <ul className="itn-flight-list">
        {visibleFlights.map((flight) => {
          const departure = parseLocalTime(flight.departure.localTime);
          const arrival = parseLocalTime(flight.arrival.localTime);
          const dayOffset = computeDayOffset(departure.date, arrival.date);
          return (
            <li key={flight.id} className="itn-flight-row">
              <div className="grid gap-1">
                <Link
                  href={ROUTES.flightDetails(flight.id)}
                  className="itn-link itn-flight-route"
                >
                  {flight.departure.iataCode} {departure.time} → {flight.arrival.iataCode}{" "}
                  {arrival.time}
                  {dayOffset && <sup className="itn-flight-day-offset"> {dayOffset}</sup>}
                </Link>
                <span className="itn-entry-sub">
                  {flight.airline.name} {flight.number} ·{" "}
                  {formatDuration(flight.departure.timestamp, flight.arrival.timestamp)}
                </span>
              </div>
              <span className="itn-amount">from {formatCents(flight.lowestTotalFare)}</span>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="itn-block">
      <div className="itn-block-head">
        <h4 className="itn-block-title">{title}</h4>
        {isTruncated && (
          <span className="itn-entry-sub tabular-val">
            Showing {visibleFlights.length} of {effectiveTotal}
          </span>
        )}
      </div>
      {content}
    </div>
  );
}

interface AirportsLoadState {
  attempt: number;
  items: AirportItem[] | null;
  error: boolean;
}

export interface FlightSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itinerary: ItineraryDetail;
}

export function FlightSearchDialog({ open, onOpenChange, itinerary }: FlightSearchDialogProps) {
  const [today] = useState(todayLocalIso);
  const [criteria, setCriteria] = useState<FlightCriteria>(() => ({
    origin: "",
    tripType: "round-trip",
    outboundDate: itinerary.startDate,
    returnDate: itinerary.endDate ?? itinerary.startDate,
    adults: 1,
    children: 0,
    infants: 0,
    cabinClass: "",
  }));
  const [errors, setErrors] = useState<CriteriaErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<ItineraryFlightSearch | null>(null);
  const [destinations, setDestinations] = useState<DestinationResult[]>([]);

  const [airportsAttempt, setAirportsAttempt] = useState(0);
  const [airportsState, setAirportsState] = useState<AirportsLoadState>({
    attempt: -1,
    items: null,
    error: false,
  });
  const airportsSettled = airportsState.attempt === airportsAttempt;

  useEffect(() => {
    if (!open || airportsSettled) {
      return;
    }
    const controller = new AbortController();
    listAllAirports({ signal: controller.signal })
      .then((items) => {
        if (!controller.signal.aborted) {
          setAirportsState({ attempt: airportsAttempt, items, error: false });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAirportsState({ attempt: airportsAttempt, items: null, error: true });
        }
      });
    return () => controller.abort();
  }, [open, airportsAttempt, airportsSettled]);

  const airportGroups = useMemo(() => {
    const groups = new Map<string, AirportItem[]>();
    for (const airport of airportsState.items ?? []) {
      const key = airport.country?.name ?? "Other";
      const list = groups.get(key) ?? [];
      list.push(airport);
      groups.set(key, list);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([country, airports]) => ({
        country,
        airports: airports.sort((a, b) => a.iataCode.localeCompare(b.iataCode)),
      }));
  }, [airportsState.items]);

  const update = (patch: Partial<FlightCriteria>) => {
    setCriteria((previous) => ({ ...previous, ...patch }));
    setErrors((previous) => {
      const next = { ...previous };
      for (const key of Object.keys(patch) as (keyof FlightCriteria)[]) {
        delete next[key];
      }
      return next;
    });
  };

  const handleOpenChange = (next: boolean) => {
    if (pending && !next) {
      return;
    }
    if (!next) {
      setErrors({});
      setFormError(null);
    }
    onOpenChange(next);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) {
      return;
    }
    const nextErrors = validateCriteria(criteria, today);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setFormError(null);
    setPending(true);
    try {
      let returnDate: string | undefined;
      if (criteria.tripType === "round-trip") {
        returnDate = criteria.returnDate;
      }
      const found = await getItineraryFlightSearch(itinerary.id, {
        origin: criteria.origin,
        tripType: criteria.tripType,
        outboundDate: criteria.outboundDate,
        returnDate,
        adults: criteria.adults,
        children: criteria.children,
        infants: criteria.infants,
        cabinClass: criteria.cabinClass || undefined,
      });

      const settled = await Promise.all(
        found.searches.map(async (search, index): Promise<DestinationResult> => {
          const airport = found.destinationAirports[index];
          let label = found.destinationCity.name;
          if (airport) {
            label = `${airport.iataCode} · ${airport.name}`;
          }
          try {
            const response = await searchFlights(search.query as unknown as SearchFlightsParams);
            return { airportId: airport?.id ?? String(index), label, query: search.query, response, error: null };
          } catch (err) {
            return {
              airportId: airport?.id ?? String(index),
              label,
              query: search.query,
              response: null,
              error: describeApiError(err, "These flights could not be loaded."),
            };
          }
        }),
      );
      setResult(found);
      setDestinations(settled);
    } catch (err) {
      setFormError(describeApiError(err, "The flight search could not be prepared. Try again."));
    } finally {
      setPending(false);
    }
  };

  const continueHref = (destination: DestinationResult) => {
    if (!result) {
      return ROUTES.flights;
    }
    const airport = result.destinationAirports.find((item) => item.id === destination.airportId);
    const query = destination.query;
    let returnDate: string | undefined;
    if (query.returnDate !== undefined) {
      returnDate = String(query.returnDate);
    }
    return buildQueryHref(ROUTES.flights, {
      departureAirportId: result.origin.id,
      arrivalAirportId: airport?.id,
      departureDate: String(query.departureDate ?? result.outboundDate),
      returnDate,
      adults: result.passengers.adults,
      children: result.passengers.children || undefined,
      infants: result.passengers.infants || undefined,
      cabin: result.cabinClass ?? undefined,
      fromItinerary: itinerary.id,
    });
  };

  const formId = "itn-flight-search-form";

  let dialogTitle = "Flights for this trip";
  if (result) {
    dialogTitle = `Flights from ${result.origin.iataCode} to ${result.destinationCity.name}`;
  }

  let submitStatus: "pending" | "idle" = "idle";
  if (pending) {
    submitStatus = "pending";
  }

  let footerContent: ReactNode;
  if (result) {
    footerContent = (
      <>
        <Button variant="secondary" size="sm" onClick={() => setResult(null)}>
          Change search
        </Button>
        <Button size="sm" onClick={() => handleOpenChange(false)}>
          Done
        </Button>
      </>
    );
  } else {
    footerContent = (
      <>
        <Button variant="secondary" size="sm" disabled={pending} onClick={() => handleOpenChange(false)}>
          Cancel
        </Button>
        <Button
          type="submit"
          form={formId}
          size="sm"
          disabled={pending || itinerary.days.length === 0}
          status={submitStatus}
          pendingLabel="Searching…"
        >
          Search flights
        </Button>
      </>
    );
  }

  let bodyContent: ReactNode;
  if (result) {
    let tripTypeLabel = "One way";
    if (result.tripType === "round-trip") {
      tripTypeLabel = "Round trip";
    }

    bodyContent = (
      <div className="itn-dialog-form">
        <p className="itn-dialog-copy">
          {tripTypeLabel} · departing {formatDayDate(result.outboundDate)}
          {result.returnDate && `, returning ${formatDayDate(result.returnDate)}`} ·{" "}
          {formatTravelerCount(
            result.passengers.adults + result.passengers.children + result.passengers.infants,
          )}
          . Times are local to each airport. Select a flight to inspect fares, or open the full
          search to compare all options.
        </p>
        {destinations.map((destination) => {
          let destinationBody: ReactNode = null;
          if (destination.error) {
            destinationBody = (
              <p className="itn-form-error" role="alert">
                {destination.error}
              </p>
            );
          } else if (destination.response) {
            destinationBody = (
              <>
                {destination.response.message && (
                  <p className="itn-dialog-copy">{destination.response.message}</p>
                )}
                <FlightLeg
                  title="Outbound"
                  flights={destination.response.outbound.items}
                  totalCount={destination.response.outbound.total}
                />
                {destination.response.return && (
                  <FlightLeg
                    title="Return"
                    flights={destination.response.return.items}
                    totalCount={destination.response.return.total}
                  />
                )}
              </>
            );
          }

          return (
            <section key={destination.airportId} className="itn-panel" aria-label={destination.label}>
              <div className="itn-panel-head">
                <h3 className="itn-day-title">{destination.label}</h3>
                <ButtonLink href={continueHref(destination)} variant="secondary" size="sm">
                  Continue in flight search
                </ButtonLink>
              </div>
              {destinationBody}
            </section>
          );
        })}
      </div>
    );
  } else {
    let destinationHint = "Add a day first: flights go to the city of your first day.";
    if (itinerary.days.length > 0) {
      destinationHint = `Flights go to ${itinerary.days[0].city.name}, the city of your first day. After booking, you can link the reservation back to a day in this plan.`;
    }

    let airportsContent: ReactNode;
    if (airportsState.error) {
      airportsContent = (
        <div className="itn-inline-form" role="alert">
          <p className="itn-form-error">The airport list could not be loaded.</p>
          <Button variant="secondary" size="sm" onClick={() => setAirportsAttempt((value) => value + 1)}>
            Try again
          </Button>
        </div>
      );
    } else if (!airportsSettled) {
      airportsContent = (
        <div className="itn-skeleton-stack" role="status" aria-busy="true" aria-label="Loading airports">
          <SkeletonLine variant="short" />
          <SkeletonLine />
        </div>
      );
    } else {
      airportsContent = (
        <Select
          label="Flying from"
          value={criteria.origin}
          onChange={(event) => update({ origin: event.target.value })}
          placeholder="Choose an airport"
          error={errors.origin}
          disabled={pending}
        >
          {airportGroups.map((group) => (
            <optgroup key={group.country} label={group.country}>
              {group.airports.map((airport) => {
                let citySuffix = "";
                if (airport.city) {
                  citySuffix = `, ${airport.city.name}`;
                }
                return (
                  <option key={airport.id} value={airport.iataCode}>
                    {airport.iataCode} · {airport.name}
                    {citySuffix}
                  </option>
                );
              })}
            </optgroup>
          ))}
        </Select>
      );
    }

    const partyError = errors.adults ?? errors.children ?? errors.infants;
    let returnDateMin = today;
    if (criteria.outboundDate && criteria.outboundDate > today) {
      returnDateMin = criteria.outboundDate;
    }

    bodyContent = (
      <form id={formId} className="itn-dialog-form" onSubmit={handleSubmit} noValidate>
        <p className="itn-dialog-copy">{destinationHint}</p>

        {airportsContent}

        <SegmentedControl<ItineraryTripType>
          label="Trip type"
          options={[
            { value: "round-trip", label: "Round trip" },
            { value: "one-way", label: "One way" },
          ]}
          value={criteria.tripType}
          onChange={(tripType) => update({ tripType })}
        />

        <div className="itn-form-grid">
          <DatePicker
            label="Departure"
            value={criteria.outboundDate}
            onChange={(outboundDate) => update({ outboundDate })}
            min={today}
            error={errors.outboundDate}
            disabled={pending}
            clearable={false}
          />
          {criteria.tripType === "round-trip" && (
            <DatePicker
              label="Return"
              value={criteria.returnDate}
              onChange={(returnDate) => update({ returnDate })}
              min={returnDateMin}
              error={errors.returnDate}
              disabled={pending}
              clearable={false}
              align="end"
            />
          )}
        </div>

        <div className="itn-inline-form" role="group" aria-label="Travelers">
          <PartyStepper
            label="Adults"
            hint="12 and over"
            value={criteria.adults}
            min={Math.max(1, criteria.infants)}
            max={MAX_PASSENGERS_PER_BOOKING - criteria.children - criteria.infants}
            onChange={(adults) => {
              if (!pending) {
                update({ adults });
              }
            }}
          />
          <PartyStepper
            label="Children"
            hint="2 to 11"
            value={criteria.children}
            min={0}
            max={MAX_PASSENGERS_PER_BOOKING - criteria.adults - criteria.infants}
            onChange={(children) => {
              if (!pending) {
                update({ children });
              }
            }}
          />
          <PartyStepper
            label="Infants"
            hint="Under 2 · up to 1 per adult"
            value={criteria.infants}
            min={0}
            max={Math.min(
              criteria.adults,
              MAX_PASSENGERS_PER_BOOKING - criteria.adults - criteria.children,
            )}
            onChange={(infants) => {
              if (!pending) {
                update({ infants });
              }
            }}
          />
          {partyError && (
            <p className="itn-form-error" role="alert">
              {partyError}
            </p>
          )}
        </div>

        <Select
          label="Cabin"
          value={criteria.cabinClass}
          onChange={(event) => update({ cabinClass: event.target.value })}
          disabled={pending}
        >
          <option value="">Any cabin</option>
          {CABIN_TYPES.map((cabin) => (
            <option key={cabin} value={cabin}>
              {cabin}
            </option>
          ))}
        </Select>

        {formError && (
          <p className="itn-form-error" role="alert">
            {formError}
          </p>
        )}
      </form>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      variant="drawer"
      label="Find flights"
      title={dialogTitle}
      lightDismiss={!pending}
      footer={footerContent}
    >
      {bodyContent}
    </Dialog>
  );
}
