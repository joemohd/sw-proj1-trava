"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Dialog, Input } from "@/components/ui";
import { getItineraryHotelSearch, type ItineraryCityGroup } from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { buildQueryHref } from "@/lib/query";
import {
  addDaysIso,
  describeApiError,
  formatDayDate,
} from "../itinerary-helpers";

export function parseWholeNumber(value: string, min: number): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return parsed >= min ? parsed : null;
}

export interface HotelSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itineraryId: string;
  group: ItineraryCityGroup | null;
}

/**
 * ITN-25: hotels for one city group. The backend works out check-in (first
 * day) and check-out (the day after the last day) and returns the hotel
 * search to run, which opens on the hotels page.
 */
export function HotelSearchDialog({ open, onOpenChange, itineraryId, group }: HotelSearchDialogProps) {
  const router = useRouter();
  const [guests, setGuests] = useState("2");
  const [rooms, setRooms] = useState("1");
  const [errors, setErrors] = useState<{ guests?: string; rooms?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const formId = "itn-hotel-search-form";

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
    if (!group || pending) return;
    const guestCount = parseWholeNumber(guests, 1);
    const roomCount = parseWholeNumber(rooms, 1);
    const nextErrors = {
      guests: guestCount === null ? "Enter at least 1 guest." : undefined,
      rooms: roomCount === null ? "Enter at least 1 room." : undefined,
    };
    setErrors(nextErrors);
    if (guestCount === null || roomCount === null) return;

    setFormError(null);
    setPending(true);
    try {
      const result = await getItineraryHotelSearch(itineraryId, {
        groupIndex: group.index,
        guests: guestCount,
        rooms: roomCount,
      });
      router.push(buildQueryHref(ROUTES.hotels, result.search.query));
    } catch (err) {
      setFormError(describeApiError(err, "The hotel search could not be prepared. Try again."));
      setPending(false);
    }
  };

  return (
    <Dialog
      open={open && group !== null}
      onOpenChange={handleOpenChange}
      label="Find hotels"
      title={group ? `Hotels in ${group.city.name}` : "Hotels"}
      lightDismiss={!pending}
      footer={
        <>
          <Button variant="secondary" size="sm" disabled={pending} onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            size="sm"
            disabled={pending}
            status={pending ? "pending" : "idle"}
            pendingLabel="Preparing…"
          >
            Search hotels
          </Button>
        </>
      }
    >
      {group && (
        <form id={formId} className="itn-dialog-form" onSubmit={handleSubmit} noValidate>
          <p className="itn-dialog-copy">
            Check-in {formatDayDate(group.startDate)}, check-out{" "}
            {formatDayDate(addDaysIso(group.endDate, 1))} ({group.dayCount}{" "}
            {group.dayCount === 1 ? "night" : "nights"}), matching days {group.firstDayNumber}
            {group.lastDayNumber !== group.firstDayNumber && `–${group.lastDayNumber}`} of your
            plan.
          </p>
          <div className="itn-form-grid">
            <Input
              label="Guests"
              inputMode="numeric"
              value={guests}
              onChange={(event) => setGuests(event.target.value)}
              error={errors.guests}
              disabled={pending}
              disableNativeValidation
            />
            <Input
              label="Rooms"
              inputMode="numeric"
              value={rooms}
              onChange={(event) => setRooms(event.target.value)}
              error={errors.rooms}
              disabled={pending}
              disableNativeValidation
            />
          </div>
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
