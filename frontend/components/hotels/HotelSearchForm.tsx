"use client";

import { useState, type FormEvent, type ReactNode } from "react";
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
  initialErrors?: StayErrors;
}

interface FormErrors extends StayErrors {
  party?: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function nextDayIso(iso: string): string {
  const parsed = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed)) {
    return iso;
  }
  return new Date(parsed + DAY_MS).toISOString().slice(0, 10);
}

function parseCount(value: string, max: number): number | null {
  if (!/^\d+$/.test(value.trim())) {
    return null;
  }
  const parsed = Number(value);
  if (parsed >= 1 && parsed <= max) {
    return parsed;
  }
  return null;
}

export function HotelSearchForm({ criteria, initialErrors, draftPrefix, destinationNames = [] }: HotelSearchFormProps) {
  const initialDestination = destinationLabel(criteria);
  const draft = (key: string) => {
    if (draftPrefix) {
      return `${draftPrefix}:${key}`;
    }
    return undefined;
  };
  const [destination, setDestination] = usePersistedState(draft("hotelPlace"), initialDestination);
  const [checkIn, setCheckIn] = usePersistedState(draft("checkIn"), criteria.checkIn);
  const [checkOut, setCheckOut] = usePersistedState(draft("checkOut"), criteria.checkOut);
  const [guests, setGuests] = usePersistedState<string | number>(draft("guests"), criteria.guests);
  const [rooms, setRooms] = usePersistedState<string | number>(draft("rooms"), criteria.rooms);
  const guestCount = parseCount(String(guests), MAX_GUESTS) ?? criteria.guests;
  const roomCount = parseCount(String(rooms), MAX_ROOMS) ?? criteria.rooms;
  let guestWord = "guests";
  if (guestCount === 1) {
    guestWord = "guest";
  }
  let roomWord = "rooms";
  if (roomCount === 1) {
    roomWord = "room";
  }
  const partySummary = `${guestCount} ${guestWord} · ${roomCount} ${roomWord}`;
  const [errors, setErrors] = useState<FormErrors>(initialErrors ?? {});
  const [recent, setRecent] = useState(() => getRecentSearches("hotels"));
  const today = todayIsoUtc();
  const [selectedDestination, setSelectedDestination] = useState<string | null>(null);

  const initialKey = JSON.stringify([
    initialDestination,
    criteria.checkIn,
    criteria.checkOut,
    criteria.guests,
    criteria.rooms,
  ]);
  const [syncedInitialKey, setSyncedInitialKey] = useState(initialKey);
  const localKey = JSON.stringify([
    destination.trim(),
    checkIn,
    checkOut,
    guestCount,
    roomCount,
  ]);

  if (!draftPrefix && syncedInitialKey !== initialKey) {
    setSyncedInitialKey(initialKey);
    if (initialKey !== localKey) {
      setDestination(initialDestination);
      setCheckIn(criteria.checkIn);
      setCheckOut(criteria.checkOut);
      setGuests(criteria.guests);
      setRooms(criteria.rooms);
      setSelectedDestination(null);
      setErrors(initialErrors ?? {});
    }
  }

  const clearError = (field: keyof FormErrors) =>
    setErrors((prev) => {
      if (prev[field]) {
        return { ...prev, [field]: undefined };
      }
      return prev;
    });

  const handleCheckInChange = (value: string) => {
    setCheckIn(value);
    clearError("checkIn");
    if (checkOut && value && checkOut <= value) {
      setCheckOut("");
    }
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
  let queryQ = criteria.q;
  let queryCity = criteria.city;
  let queryCountry = criteria.country;
  if (changedPlace) {
    queryQ = place;
    queryCity = "";
    queryCountry = "";
  }
  const href = buildHotelSearchHref({
    ...criteria,
    q: queryQ,
    city: queryCity,
    country: queryCountry,
    checkIn,
    checkOut,
    guests: guestCount,
    rooms: roomCount,
    page: 1,
  });
  let liveSearchHref: string | null = null;
  if (!draftPrefix && valid && changed && knownDestination) {
    liveSearchHref = href;
  }
  const { isPending, submit } = useLiveSearch(liveSearchHref);
  let submitStatus: "pending" | "idle" = "idle";
  if (isPending) {
    submitStatus = "pending";
  }
  let statusNote: ReactNode = null;
  if (isPending) {
    statusNote = <p className="meta-text" role="status">Updating stays…</p>;
  } else if (!draftPrefix && changed && (!valid || !knownDestination)) {
    let noteText = "Previous results remain until your stay details are valid.";
    if (valid) {
      noteText = "Choose a destination suggestion or select Browse stays to update results.";
    }
    statusNote = (
      <p className="meta-text" role="status">
        {noteText}
      </p>
    );
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrors(nextErrors);
    if (!valid) {
      return;
    }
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
          min={nextDayIso(checkIn || today)}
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
              if (count >= roomCount) {
                clearError("party");
              }
            }}
          />
          <PartyStepper
            label="Rooms"
            value={roomCount}
            min={1}
            max={Math.min(guestCount, MAX_ROOMS)}
            onChange={(count) => {
              setRooms(count);
              if (count <= guestCount) {
                clearError("party");
              }
            }}
          />
        </PartyPopover>
        <Button
          type="submit"
          variant="primary"
          className="trip-search-submit"
          status={submitStatus}
          pendingLabel="Searching"
        >
          <SearchIcon size={15} />
          Browse stays
        </Button>
      </div>
      {statusNote}
    </form>
  );
}
