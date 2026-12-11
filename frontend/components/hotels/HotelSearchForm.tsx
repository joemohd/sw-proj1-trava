"use client";

import { useState, type FormEvent } from "react";
import {
  Button,
  DatePicker,
  SearchCombobox,
  SearchIcon,
} from "@/components/ui";
import {
  buildHotelSearchHref,
  destinationLabel,
  MAX_GUESTS,
  MAX_ROOMS,
  type HotelSearchCriteria,
} from "@/lib/hotels/search-params";
import { todayIsoUtc, validateStayDates, type StayErrors } from "@/lib/hotels/stay";
import {
  fetchHotelDestinationSuggestions,
  getRecentSearches,
  saveRecentSearch,
} from "@/lib/search-suggestions";
import { useLiveSearch } from "@/lib/use-live-search";
import { usePersistedState } from "@/lib/use-persisted-state";
import { PartyPopover, PartyStepper } from "@/components/search/PartyPopover";
import "@/components/search/trip-search.css";

export interface HotelSearchFormProps {
  criteria: HotelSearchCriteria;
  draftPrefix?: string;
  destinationNames?: string[];
  /** Server-side validation of the current URL, shown until the user edits. */
  initialErrors?: StayErrors;
}

interface FormErrors extends StayErrors {
  party?: string;
}

function parseCount(value: string, max: number): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const parsed = Number(value);
  return parsed >= 1 && parsed <= max ? parsed : null;
}

/**
 * Destination, stay dates, guests and rooms (HTL-11). Validates inline before
 * navigating (GEN-02); keeps active filters and sort, resets to page 1.
 */
export function HotelSearchForm({ criteria, initialErrors, draftPrefix, destinationNames = [] }: HotelSearchFormProps) {
  const initialDestination = destinationLabel(criteria);
  const draft = (key: string) => draftPrefix ? `${draftPrefix}:${key}` : undefined;
  const [destination, setDestination] = usePersistedState(draft("hotelPlace"), initialDestination);
  const [checkIn, setCheckIn] = usePersistedState(draft("checkIn"), criteria.checkIn);
  const [checkOut, setCheckOut] = usePersistedState(draft("checkOut"), criteria.checkOut);
  const [guests, setGuests] = usePersistedState<string | number>(draft("guests"), criteria.guests);
  const [rooms, setRooms] = usePersistedState<string | number>(draft("rooms"), criteria.rooms);
  const guestCount = parseCount(String(guests), MAX_GUESTS) ?? criteria.guests;
  const roomCount = parseCount(String(rooms), MAX_ROOMS) ?? criteria.rooms;
  const partySummary = `${guestCount} ${guestCount === 1 ? "guest" : "guests"} · ${roomCount} ${roomCount === 1 ? "room" : "rooms"}`;
  const [errors, setErrors] = useState<FormErrors>(initialErrors ?? {});
  const [recent, setRecent] = useState(() => getRecentSearches("hotels"));
  const today = todayIsoUtc();
  const [selectedDestination, setSelectedDestination] = useState<string | null>(null);

  const clearError = (field: keyof FormErrors) =>
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));

  const handleCheckInChange = (value: string) => {
    setCheckIn(value);
    clearError("checkIn");
    if (checkOut && value && checkOut <= value) setCheckOut("");
  };

  const nextErrors: FormErrors = validateStayDates(checkIn, checkOut, today);
  if (roomCount > guestCount) {
    nextErrors.party = "Each room needs at least one guest.";
  }
  const place = destination.trim();
  const changedPlace = place !== initialDestination;
  const changed = changedPlace || checkIn !== criteria.checkIn || checkOut !== criteria.checkOut ||
    guestCount !== criteria.guests || roomCount !== criteria.rooms;
  const valid = !Object.values(nextErrors).some(Boolean);
  const knownDestination = !changedPlace || !place || selectedDestination === place ||
    destinationNames.some((name) => name.toLowerCase() === place.toLowerCase());
  const href = buildHotelSearchHref({
    ...criteria,
    q: changedPlace ? place : criteria.q,
    city: changedPlace ? "" : criteria.city,
    country: changedPlace ? "" : criteria.country,
    checkIn,
    checkOut,
    guests: guestCount,
    rooms: roomCount,
    page: 1,
  });
  const { isPending, submit } = useLiveSearch(!draftPrefix && valid && changed && knownDestination ? href : null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrors(nextErrors);
    if (!valid) return;
    if (place) {
      saveRecentSearch("hotels", {
        id: place.toLowerCase(), label: place, sublabel: "Destination", value: place, cityName: place,
      });
      setRecent(getRecentSearches("hotels"));
    }
    submit(href, Boolean(draftPrefix));
  };

  return (
    <form
      id="hotel-search"
      className="trip-search"
      onSubmit={handleSubmit}
      noValidate
      role="search"
      aria-label="Search hotels"
    >
      <div className="trip-search-fields is-hotel">
        <SearchCombobox
          label="Destination"
          placeholder="City or country (e.g. Santorini)"
          value={destination}
          onValueChange={(value) => {
            setDestination(value);
            setSelectedDestination(null);
          }}
          onSelectSuggestion={(item) => setSelectedDestination(item.value)}
          loadSuggestions={fetchHotelDestinationSuggestions}
          recentSuggestions={recent}
          fieldClassName="trip-search-destination"
        />
        <DatePicker
          label="Check-in"
          placeholder="Check-in date"
          min={today}
          value={checkIn}
          rangeStart={checkIn}
          rangeEnd={checkOut}
          onChange={handleCheckInChange}
          error={errors.checkIn}
        />
        <DatePicker
          label="Check-out"
          placeholder="Check-out date"
          min={checkIn || today}
          value={checkOut}
          rangeStart={checkIn}
          rangeEnd={checkOut}
          onChange={(value) => {
            setCheckOut(value);
            clearError("checkOut");
          }}
          error={errors.checkOut}
          align="end"
        />
        <PartyPopover label="Guests & rooms" summary={partySummary} error={errors.party}>
          <PartyStepper
            label="Guests"
            value={guestCount}
            min={roomCount}
            max={MAX_GUESTS}
            onChange={(count) => {
              setGuests(count);
              if (count >= roomCount) clearError("party");
            }}
          />
          <PartyStepper
            label="Rooms"
            value={roomCount}
            min={1}
            max={Math.min(guestCount, MAX_ROOMS)}
            onChange={(count) => {
              setRooms(count);
              if (count <= guestCount) clearError("party");
            }}
          />
        </PartyPopover>
        <Button
          type="submit"
          variant="primary"
          className="trip-search-submit"
          status={isPending ? "pending" : "idle"}
          pendingLabel="Searching"
        >
          <SearchIcon size={15} />
          Browse stays
        </Button>
      </div>
      {isPending ? (
        <p className="meta-text" role="status">Updating stays…</p>
      ) : !draftPrefix && changed && (!valid || !knownDestination) && (
        <p className="meta-text" role="status">
          {valid ? "Choose a destination suggestion or select Browse stays to update results." : "Previous results remain until your stay details are valid."}
        </p>
      )}
    </form>
  );
}
