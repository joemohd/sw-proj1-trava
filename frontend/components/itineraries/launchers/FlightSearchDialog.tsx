"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Button,
  ButtonLink,
  DatePicker,
  Dialog,
  Input,
  SegmentedControl,
  Select,
  SkeletonLine,
} from "@/components/ui";
import {
  CABIN_TYPES,
  getItineraryFlightSearch,
  listAllAirports,
  searchFlights,
  type AirportItem,
  type FlightSearchItem,
  type ItineraryDetail,
  type ItineraryFlightSearch,
  type ItineraryTripType,
  type SearchFlightsParams,
  type SearchFlightsResponse,
} from "@/lib/api";
import { formatCents, formatDuration, parseLocalTime } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { buildQueryHref } from "@/lib/query";
import { describeApiError, formatDayDate } from "../itinerary-helpers";
import { parseWholeNumber } from "./HotelSearchDialog";

interface FlightCriteria {
  origin: string;
  tripType: ItineraryTripType;
  outboundDate: string;
  returnDate: string;
  adults: string;
  children: string;
  infants: string;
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

function formatTravelerCount(count: number): string {
  return `${count} ${count === 1 ? "traveler" : "travelers"}`;
}

function validateCriteria(criteria: FlightCriteria): CriteriaErrors {
  const errors: CriteriaErrors = {};
  if (!criteria.origin) errors.origin = "Choose the airport you fly from.";
  if (!criteria.outboundDate) errors.outboundDate = "Choose a departure date.";
  if (criteria.tripType === "round-trip") {
    if (!criteria.returnDate) errors.returnDate = "Choose a return date.";
    else if (criteria.outboundDate && criteria.returnDate < criteria.outboundDate) {
      errors.returnDate = "The return date cannot be before the departure date.";
    }
  }
  if (parseWholeNumber(criteria.adults, 1) === null) errors.adults = "At least 1 adult.";
  if (parseWholeNumber(criteria.children, 0) === null) errors.children = "Enter 0 or more.";
  if (parseWholeNumber(criteria.infants, 0) === null) errors.infants = "Enter 0 or more.";
  return errors;
}

function FlightLeg({ title, flights }: { title: string; flights: FlightSearchItem[] }) {
  return (
    <div className="itn-block">
      <h4 className="itn-block-title">{title}</h4>
      {flights.length === 0 ? (
        <p className="itn-empty-line">No flights on this date.</p>
      ) : (
        <ul className="itn-flight-list">
          {flights.slice(0, RESULTS_PER_LEG).map((flight) => {
            const departure = parseLocalTime(flight.departure.localTime);
            const arrival = parseLocalTime(flight.arrival.localTime);
            return (
              <li key={flight.id} className="itn-flight-row">
                <div className="grid gap-1">
                  <span className="itn-flight-route">
                    {flight.departure.iataCode} {departure.time} → {flight.arrival.iataCode} {arrival.time}
                  </span>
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
      )}
    </div>
  );
}

export interface FlightSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itinerary: ItineraryDetail;
}

/**
 * ITN-26: flights from a chosen origin airport to the city of the first day.
 * Dates default to the start date and the last day's date. The backend returns
 * one flight search per destination airport; results show here, and each can
 * be continued in the flight search page. Times are airport-local (GEN-06).
 */
export function FlightSearchDialog({ open, onOpenChange, itinerary }: FlightSearchDialogProps) {
  const [criteria, setCriteria] = useState<FlightCriteria>(() => ({
    origin: "",
    tripType: "round-trip",
    outboundDate: itinerary.startDate,
    returnDate: itinerary.endDate ?? itinerary.startDate,
    adults: "1",
    children: "0",
    infants: "0",
    cabinClass: "",
  }));
  const [errors, setErrors] = useState<CriteriaErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<ItineraryFlightSearch | null>(null);
  const [destinations, setDestinations] = useState<DestinationResult[]>([]);

  const [airportsAttempt, setAirportsAttempt] = useState(0);
  const [airportsState, setAirportsState] = useState<{
    attempt: number;
    items: AirportItem[] | null;
    error: boolean;
  }>({ attempt: -1, items: null, error: false });
  const airportsSettled = airportsState.attempt === airportsAttempt;

  useEffect(() => {
    if (!open || airportsSettled) return;
    const controller = new AbortController();
    listAllAirports({ signal: controller.signal })
      .then((items) => {
        if (!controller.signal.aborted) setAirportsState({ attempt: airportsAttempt, items, error: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setAirportsState({ attempt: airportsAttempt, items: null, error: true });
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
      for (const key of Object.keys(patch) as (keyof FlightCriteria)[]) delete next[key];
      return next;
    });
  };

  const handleOpenChange = (next: boolean) => {
    if (pending && !next) return;
    if (!next) {
      setErrors({});
      setFormError(null);
    }
    onOpenChange(next);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const nextErrors = validateCriteria(criteria);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setFormError(null);
    setPending(true);
    try {
      const found = await getItineraryFlightSearch(itinerary.id, {
        origin: criteria.origin,
        tripType: criteria.tripType,
        outboundDate: criteria.outboundDate,
        returnDate: criteria.tripType === "round-trip" ? criteria.returnDate : undefined,
        adults: Number(criteria.adults),
        children: Number(criteria.children),
        infants: Number(criteria.infants),
        cabinClass: criteria.cabinClass || undefined,
      });

      // Run the flight search (FLT-11, FLT-12) the backend prepared for each destination airport
      const settled = await Promise.all(
        found.searches.map(async (search, index): Promise<DestinationResult> => {
          const airport = found.destinationAirports[index];
          const label = airport ? `${airport.iataCode} · ${airport.name}` : found.destinationCity.name;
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
    if (!result) return ROUTES.flights;
    const airport = result.destinationAirports.find((item) => item.id === destination.airportId);
    const query = destination.query;
    // Same query keys /flights reads (readFlightSearchValues in components/flights)
    return buildQueryHref(ROUTES.flights, {
      departureAirportId: result.origin.id,
      arrivalAirportId: airport?.id,
      departureDate: String(query.departureDate ?? result.outboundDate),
      returnDate: query.returnDate !== undefined ? String(query.returnDate) : undefined,
      adults: result.passengers.adults,
      children: result.passengers.children || undefined,
      infants: result.passengers.infants || undefined,
      cabin: result.cabinClass ?? undefined,
    });
  };

  const formId = "itn-flight-search-form";

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      variant="drawer"
      label="Find flights"
      title={
        result
          ? `Flights from ${result.origin.iataCode} to ${result.destinationCity.name}`
          : "Flights for this trip"
      }
      lightDismiss={!pending}
      footer={
        result ? (
          <>
            <Button variant="secondary" size="sm" onClick={() => setResult(null)}>
              Change search
            </Button>
            <Button size="sm" onClick={() => handleOpenChange(false)}>
              Done
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" size="sm" disabled={pending} onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form={formId}
              size="sm"
              disabled={pending || itinerary.days.length === 0}
              status={pending ? "pending" : "idle"}
              pendingLabel="Searching…"
            >
              Search flights
            </Button>
          </>
        )
      }
    >
      {result ? (
        <div className="itn-dialog-form">
          <p className="itn-dialog-copy">
            {result.tripType === "round-trip" ? "Round trip" : "One way"} · departing{" "}
            {formatDayDate(result.outboundDate)}
            {result.returnDate && `, returning ${formatDayDate(result.returnDate)}`} ·{" "}
            {formatTravelerCount(
              result.passengers.adults + result.passengers.children + result.passengers.infants,
            )}
            . Times are local to each airport.
          </p>
          {destinations.map((destination) => (
            <section key={destination.airportId} className="itn-panel" aria-label={destination.label}>
              <div className="itn-panel-head">
                <h3 className="itn-day-title">{destination.label}</h3>
                <ButtonLink href={continueHref(destination)} variant="secondary" size="sm">
                  Continue in flight search
                </ButtonLink>
              </div>
              {destination.error ? (
                <p className="itn-form-error" role="alert">
                  {destination.error}
                </p>
              ) : destination.response ? (
                <>
                  {destination.response.message && (
                    <p className="itn-dialog-copy">{destination.response.message}</p>
                  )}
                  <FlightLeg title="Outbound" flights={destination.response.outbound.items} />
                  {destination.response.return && (
                    <FlightLeg title="Return" flights={destination.response.return.items} />
                  )}
                </>
              ) : null}
            </section>
          ))}
        </div>
      ) : (
        <form id={formId} className="itn-dialog-form" onSubmit={handleSubmit} noValidate>
          <p className="itn-dialog-copy">
            {itinerary.days.length === 0
              ? "Add a day first: flights go to the city of your first day."
              : `Flights go to ${itinerary.days[0].city.name}, the city of your first day.`}
          </p>

          {airportsState.error ? (
            <div className="itn-inline-form" role="alert">
              <p className="itn-form-error">The airport list could not be loaded.</p>
              <Button variant="secondary" size="sm" onClick={() => setAirportsAttempt((value) => value + 1)}>
                Try again
              </Button>
            </div>
          ) : !airportsSettled ? (
            <div className="itn-skeleton-stack" role="status" aria-busy="true" aria-label="Loading airports">
              <SkeletonLine variant="short" />
              <SkeletonLine />
            </div>
          ) : (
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
                  {group.airports.map((airport) => (
                    <option key={airport.id} value={airport.iataCode}>
                      {airport.iataCode} · {airport.name}
                      {airport.city ? `, ${airport.city.name}` : ""}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          )}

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
              error={errors.outboundDate}
              disabled={pending}
              clearable={false}
            />
            {criteria.tripType === "round-trip" && (
              <DatePicker
                label="Return"
                value={criteria.returnDate}
                onChange={(returnDate) => update({ returnDate })}
                min={criteria.outboundDate || undefined}
                error={errors.returnDate}
                disabled={pending}
                clearable={false}
                align="end"
              />
            )}
          </div>

          <div className="itn-form-grid itn-form-grid-3">
            <Input
              label="Adults"
              inputMode="numeric"
              value={criteria.adults}
              onChange={(event) => update({ adults: event.target.value })}
              hint="12 and over"
              error={errors.adults}
              disabled={pending}
              disableNativeValidation
            />
            <Input
              label="Children"
              inputMode="numeric"
              value={criteria.children}
              onChange={(event) => update({ children: event.target.value })}
              hint="2 to 11"
              error={errors.children}
              disabled={pending}
              disableNativeValidation
            />
            <Input
              label="Infants"
              inputMode="numeric"
              value={criteria.infants}
              onChange={(event) => update({ infants: event.target.value })}
              hint="Under 2"
              error={errors.infants}
              disabled={pending}
              disableNativeValidation
            />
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
      )}
    </Dialog>
  );
}
