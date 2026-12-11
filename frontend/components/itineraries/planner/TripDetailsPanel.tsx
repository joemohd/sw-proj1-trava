"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button, DatePicker, Input } from "@/components/ui";
import {
  ITINERARY_TITLE_MAX_LENGTH,
  updateItinerary,
  type ItineraryDetail,
  type UpdateItineraryPayload,
} from "@/lib/api";
import { CountryPicker } from "../CountryPicker";
import { describeApiError } from "../itinerary-helpers";
import { PdfExportButton, VisibilitySwitch } from "../mine/OwnerControls";
import { validateTripFields, type TripFieldErrors } from "../mine/NewItineraryView";
import type { PlannerRun } from "./EditableDay";

export interface TripDetailsPanelProps {
  itinerary: ItineraryDetail;
  run: PlannerRun;
  onApply: (detail: ItineraryDetail) => void;
  onRequestDelete: () => void;
}

function sameCodes(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((code, index) => code === b[index]);
}

export function TripDetailsPanel({ itinerary, run, onApply, onRequestDelete }: TripDetailsPanelProps) {
  const [title, setTitle] = useState(itinerary.title);
  const [countries, setCountries] = useState(itinerary.countries);
  const [startDate, setStartDate] = useState(itinerary.startDate);
  const [errors, setErrors] = useState<TripFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [userOpen, setUserOpen] = useState(false);

  const changes: UpdateItineraryPayload = {};
  if (title.trim() !== itinerary.title) {
    changes.title = title.trim();
  }
  if (!sameCodes(countries, itinerary.countries)) {
    changes.countries = countries;
  }
  if (startDate !== itinerary.startDate) {
    changes.startDate = startDate;
  }
  const dirty = Object.keys(changes).length > 0;
  const isOpen = userOpen || dirty || Boolean(formError);

  useEffect(() => {
    if (!dirty || pending) {
      return;
    }
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [dirty, pending]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || !dirty) {
      return;
    }
    const nextErrors = validateTripFields({ title, countries, startDate });
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setPending(true);
    try {
      let savedMessage: string;
      if (changes.startDate) {
        savedMessage = "Trip details saved. Day dates moved with the new start date.";
      } else {
        savedMessage = "Trip details saved";
      }
      const updated = await run(
        () => updateItinerary(itinerary.id, changes),
        savedMessage,
      );
      setTitle(updated.title);
      setCountries(updated.countries);
      setStartDate(updated.startDate);
    } catch (err) {
      setFormError(describeApiError(err, "The trip details could not be saved. Try again."));
    } finally {
      setPending(false);
    }
  };

  const resetForm = () => {
    setTitle(itinerary.title);
    setCountries(itinerary.countries);
    setStartDate(itinerary.startDate);
    setErrors({});
    setFormError(null);
  };

  let submitStatus: "pending" | "idle";
  if (pending) {
    submitStatus = "pending";
  } else {
    submitStatus = "idle";
  }

  return (
    <details
      className="itn-panel itn-details-disclosure"
      open={isOpen}
      onToggle={(event) => {
        setUserOpen(event.currentTarget.open);
      }}
    >
      <summary className="itn-details-summary">
        Trip settings · title, dates, visibility &amp; delete
      </summary>

      <div className="itn-details-body" role="region" aria-labelledby="itn-trip-details">
        <div className="itn-panel-head">
          <h2 id="itn-trip-details" className="itn-panel-title">
            Trip details
          </h2>
          <PdfExportButton itineraryId={itinerary.id} title={itinerary.title} />
        </div>

        <form className="itn-form" onSubmit={handleSubmit} noValidate>
          <Input
            label="Title"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setErrors((previous) => ({ ...previous, title: undefined }));
            }}
            maxLength={ITINERARY_TITLE_MAX_LENGTH}
            hint={`${title.trim().length} / ${ITINERARY_TITLE_MAX_LENGTH} characters`}
            error={errors.title}
            required
            disabled={pending}
            disableNativeValidation
          />
          <CountryPicker
            value={countries}
            onChange={(next) => {
              setCountries(next);
              setErrors((previous) => ({ ...previous, countries: undefined }));
            }}
            error={errors.countries}
            disabled={pending}
          />
          <DatePicker
            label="Start date"
            value={startDate}
            onChange={(next) => {
              setStartDate(next);
              setErrors((previous) => ({ ...previous, startDate: undefined }));
            }}
            hint="Day dates follow from the start date, so changing it moves every day."
            error={errors.startDate}
            disabled={pending}
            clearable={false}
          />
          {formError && (
            <p className="itn-form-error" role="alert">
              {formError}
            </p>
          )}
          <div className="itn-form-actions">
            <Button
              type="submit"
              size="sm"
              disabled={pending || !dirty}
              status={submitStatus}
              pendingLabel="Saving…"
            >
              Save details
            </Button>
            {dirty && (
              <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={resetForm}>
                Discard changes
              </Button>
            )}
          </div>
        </form>

        <VisibilitySwitch itinerary={itinerary} onUpdated={onApply} />

        <div className="itn-danger-zone">
          <p className="itn-budget-foot m-0">
            Deleting removes the itinerary for good. Copies others cloned are not affected.
          </p>
          <Button variant="destructive" size="sm" onClick={onRequestDelete}>
            Delete itinerary
          </Button>
        </div>
      </div>
    </details>
  );
}
