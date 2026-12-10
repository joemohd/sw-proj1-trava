"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  Button,
  DatePicker,
  Input,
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

export interface HotelSearchFormProps {
  criteria: HotelSearchCriteria;
  /** Server-side validation of the current URL, shown until the user edits. */
  initialErrors?: StayErrors;
}

interface FormErrors extends StayErrors {
  guests?: string;
  rooms?: string;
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
export function HotelSearchForm({ criteria, initialErrors }: HotelSearchFormProps) {
  const router = useRouter();
  const initialDestination = destinationLabel(criteria);
  const [destination, setDestination] = useState(initialDestination);
  const [checkIn, setCheckIn] = useState(criteria.checkIn);
  const [checkOut, setCheckOut] = useState(criteria.checkOut);
  const [guests, setGuests] = useState(String(criteria.guests));
  const [rooms, setRooms] = useState(String(criteria.rooms));
  const [errors, setErrors] = useState<FormErrors>(initialErrors ?? {});
  const [recent] = useState(() => getRecentSearches("hotels"));
  const today = todayIsoUtc();

  const clearError = (field: keyof FormErrors) =>
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));

  const handleCheckInChange = (value: string) => {
    setCheckIn(value);
    clearError("checkIn");
    if (checkOut && value && checkOut <= value) setCheckOut("");
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const guestCount = parseCount(guests, MAX_GUESTS);
    const roomCount = parseCount(rooms, MAX_ROOMS);
    const nextErrors: FormErrors = {
      ...validateStayDates(checkIn, checkOut, today),
      guests: guestCount === null ? `Enter between 1 and ${MAX_GUESTS} guests.` : undefined,
      rooms: roomCount === null ? `Enter between 1 and ${MAX_ROOMS} rooms.` : undefined,
    };
    if (guestCount !== null && roomCount !== null && roomCount > guestCount) {
      nextErrors.rooms = "Each room needs at least one guest.";
    }
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    const place = destination.trim();
    const changedPlace = place !== initialDestination;
    if (place) {
      saveRecentSearch("hotels", {
        id: place.toLowerCase(),
        label: place,
        sublabel: "Destination",
        value: place,
        cityName: place,
      });
    }

    router.push(
      buildHotelSearchHref({
        ...criteria,
        q: changedPlace ? place : criteria.q,
        city: changedPlace ? "" : criteria.city,
        country: changedPlace ? "" : criteria.country,
        checkIn,
        checkOut,
        guests: guestCount ?? 1,
        rooms: roomCount ?? 1,
        page: 1,
      }),
    );
  };

  return (
    <form
      id="hotel-search"
      className="hotel-search-form"
      onSubmit={handleSubmit}
      noValidate
      aria-label="Search hotels"
    >
      <SearchCombobox
        label="Destination"
        placeholder="City or country"
        value={destination}
        onValueChange={setDestination}
        loadSuggestions={fetchHotelDestinationSuggestions}
        recentSuggestions={recent}
        fieldClassName="hotel-search-destination"
      />
      <DatePicker
        label="Check-in"
        placeholder="Add date"
        min={today}
        value={checkIn}
        rangeStart={checkIn}
        rangeEnd={checkOut}
        onChange={handleCheckInChange}
        error={errors.checkIn}
      />
      <DatePicker
        label="Check-out"
        placeholder="Add date"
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
      <Input
        label="Guests"
        type="number"
        inputMode="numeric"
        min={1}
        max={MAX_GUESTS}
        value={guests}
        onChange={(event) => {
          setGuests(event.target.value);
          clearError("guests");
        }}
        error={errors.guests}
        disableNativeValidation
        fieldClassName="hotel-search-count"
      />
      <Input
        label="Rooms"
        type="number"
        inputMode="numeric"
        min={1}
        max={MAX_ROOMS}
        value={rooms}
        onChange={(event) => {
          setRooms(event.target.value);
          clearError("rooms");
        }}
        error={errors.rooms}
        disableNativeValidation
        fieldClassName="hotel-search-count"
      />
      <Button type="submit" variant="primary" className="hotel-search-submit">
        <SearchIcon size={15} />
        Search stays
      </Button>
    </form>
  );
}
