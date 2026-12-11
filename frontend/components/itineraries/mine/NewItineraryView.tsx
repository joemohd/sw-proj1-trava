"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Breadcrumbs,
  Button,
  ButtonLink,
  DatePicker,
  Eyebrow,
  Heading,
  Input,
  useToast,
} from "@/components/ui";
import { createItinerary, ITINERARY_TITLE_MAX_LENGTH } from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { CountryPicker } from "../CountryPicker";
import { describeApiError } from "../itinerary-helpers";

interface TripFields {
  title: string;
  countries: string[];
  startDate: string;
}

export type TripFieldErrors = Partial<Record<keyof TripFields, string>>;

export function validateTripFields(fields: TripFields): TripFieldErrors {
  const errors: TripFieldErrors = {};
  const title = fields.title.trim();
  if (!title) {
    errors.title = "Give the itinerary a title.";
  }
  else if (title.length > ITINERARY_TITLE_MAX_LENGTH) {
    errors.title = `Keep the title to ${ITINERARY_TITLE_MAX_LENGTH} characters or fewer.`;
  }
  if (fields.countries.length === 0) {
    errors.countries = "Choose at least one country.";
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.startDate)) {
    errors.startDate = "Choose a start date.";
  }
  return errors;
}

function NewItineraryForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [fields, setFields] = useState<TripFields>({ title: "", countries: [], startDate: "" });
  const [errors, setErrors] = useState<TripFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const update = (patch: Partial<TripFields>) => {
    setFields((previous) => ({ ...previous, ...patch }));
    setErrors((previous) => {
      const next = { ...previous };
      for (const key of Object.keys(patch) as (keyof TripFields)[]) {
        delete next[key];
      }
      return next;
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    const nextErrors = validateTripFields(fields);
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const created = await createItinerary({
        title: fields.title.trim(),
        countries: fields.countries,
        startDate: fields.startDate,
      });
      toast("Itinerary created. Add your first day.");
      router.push(ROUTES.editItinerary(created.id));
    } catch (err) {
      setFormError(describeApiError(err, "The itinerary could not be created. Try again."));
      setSubmitting(false);
    }
  };

  const titleLength = fields.title.trim().length;
  let submitStatus: "pending" | "idle" = "idle";
  if (submitting) {
    submitStatus = "pending";
  }

  return (
    <form className="itn-panel itn-form itn-form-narrow" onSubmit={handleSubmit} noValidate>
      <Input
        label="Title"
        value={fields.title}
        onChange={(event) => update({ title: event.target.value })}
        onBlur={() =>
          setErrors((previous) => ({ ...previous, title: validateTripFields(fields).title }))
        }
        maxLength={ITINERARY_TITLE_MAX_LENGTH}
        placeholder="Ten days along the Nile"
        hint={`${titleLength} / ${ITINERARY_TITLE_MAX_LENGTH} characters`}
        error={errors.title}
        required
        disableNativeValidation
        disabled={submitting}
      />

      <CountryPicker
        value={fields.countries}
        onChange={(countries) => update({ countries })}
        error={errors.countries}
        disabled={submitting}
      />

      <DatePicker
        label="Start date"
        value={fields.startDate}
        onChange={(startDate) => update({ startDate })}
        hint="Each day's date follows from this date. Changing it later moves every day."
        error={errors.startDate}
        disabled={submitting}
      />

      <p className="itn-notice">
        New itineraries start private. You can publish yours from the planner when it is ready.
      </p>

      {formError && (
        <p className="itn-form-error" role="alert">
          {formError}
        </p>
      )}

      <div className="itn-form-actions">
        <Button
          type="submit"
          variant="primary"
          disabled={submitting}
          status={submitStatus}
          pendingLabel="Creating…"
        >
          Create itinerary
        </Button>
        <ButtonLink href={ROUTES.myItineraries} variant="secondary">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}

export function NewItineraryView() {
  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="New itinerary">
      {() => (
        <div className="app-container itn-page">
          <Breadcrumbs
            items={[
              { label: "My itineraries", href: ROUTES.myItineraries },
              { label: "New itinerary" },
            ]}
            className="mb-6"
          />
          <header className="itn-head">
            <div className="itn-head-copy">
              <Eyebrow>Itineraries</Eyebrow>
              <Heading as="h1">Plan a new trip</Heading>
            </div>
          </header>
          <NewItineraryForm />
        </div>
      )}
    </AuthenticatedShell>
  );
}
