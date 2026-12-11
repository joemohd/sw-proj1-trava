"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PartyStepper } from "@/components/search/PartyPopover";
import "@/components/search/trip-search.css";
import { Button, Dialog } from "@/components/ui";
import { getItineraryHotelSearch, type ItineraryCityGroup } from "@/lib/api";
import { MAX_GUESTS, MAX_ROOMS } from "@/lib/hotels/search-params";
import { ROUTES } from "@/lib/routes";
import { buildQueryHref } from "@/lib/query";
import {
  addDaysIso,
  describeApiError,
  formatDateWithYear,
} from "../itinerary-helpers";

interface HotelSearchFormErrors {
  guests?: string;
  rooms?: string;
}

export interface HotelSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itineraryId: string;
  group: ItineraryCityGroup | null;
}

export function HotelSearchDialog({ open, onOpenChange, itineraryId, group }: HotelSearchDialogProps) {
  const router = useRouter();
  const [guests, setGuests] = useState(2);
  const [rooms, setRooms] = useState(1);
  const [errors, setErrors] = useState<HotelSearchFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const formId = "itn-hotel-search-form";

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
    if (!group || pending) {
      return;
    }
    const nextErrors: HotelSearchFormErrors = {};
    if (!Number.isInteger(guests) || guests < 1) {
      nextErrors.guests = "Choose at least 1 guest.";
    }
    if (!Number.isInteger(rooms) || rooms < 1) {
      nextErrors.rooms = "Choose at least 1 room.";
    } else if (rooms > guests) {
      nextErrors.rooms = "Rooms cannot exceed the number of guests.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setFormError(null);
    setPending(true);
    try {
      const result = await getItineraryHotelSearch(itineraryId, {
        groupIndex: group.index,
        guests,
        rooms,
      });
      router.push(
        buildQueryHref(ROUTES.hotels, {
          ...result.search.query,
          fromItinerary: itineraryId,
        }),
      );
    } catch (err) {
      setFormError(describeApiError(err, "The hotel search could not be prepared. Try again."));
      setPending(false);
    }
  };

  let dialogTitle = "Hotels";
  let nightUnit = "nights";
  if (group) {
    dialogTitle = `Hotels in ${group.city.name}`;
    if (group.dayCount === 1) {
      nightUnit = "night";
    }
  }
  let submitStatus: "pending" | "idle" = "idle";
  if (pending) {
    submitStatus = "pending";
  }

  const partyError = errors.guests ?? errors.rooms;

  return (
    <Dialog
      open={open && group !== null}
      onOpenChange={handleOpenChange}
      label="Find hotels"
      title={dialogTitle}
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
            status={submitStatus}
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
            Check-in {formatDateWithYear(group.startDate)}, check-out{" "}
            {formatDateWithYear(addDaysIso(group.endDate, 1))} ({group.dayCount} {nightUnit}), matching days{" "}
            {group.firstDayNumber}
            {group.lastDayNumber !== group.firstDayNumber && `–${group.lastDayNumber}`} of your
            plan. Opens hotel search with these dates pre-filled so you can book and link your stay.
          </p>
          <div className="itn-inline-form" role="group" aria-label="Guests and rooms">
            <PartyStepper
              label="Guests"
              value={guests}
              min={Math.max(1, rooms)}
              max={MAX_GUESTS}
              onChange={(count) => {
                if (!pending) {
                  setGuests(count);
                  setErrors({});
                }
              }}
            />
            <PartyStepper
              label="Rooms"
              hint="Up to 1 room per guest"
              value={rooms}
              min={1}
              max={Math.min(guests, MAX_ROOMS)}
              onChange={(count) => {
                if (!pending) {
                  setRooms(count);
                  setErrors({});
                }
              }}
            />
            {partyError && (
              <p className="itn-form-error" role="alert">
                {partyError}
              </p>
            )}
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
