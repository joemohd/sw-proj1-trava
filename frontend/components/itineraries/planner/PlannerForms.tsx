"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Button, Input, Select, Textarea } from "@/components/ui";
import {
  ACTIVITY_DESCRIPTION_MAX_LENGTH,
  ACTIVITY_NAME_MAX_LENGTH,
  BUDGET_CATEGORIES,
  BUDGET_NOTE_MAX_LENGTH,
  DAY_NOTES_MAX_LENGTH,
  TRANSPORT_MODE_MAX_LENGTH,
  type BudgetCategory,
  type CreateActivityPayload,
  type CreateBudgetPayload,
  type CreateTransportCostPayload,
  type ItineraryActivity,
  type ItineraryBudgetEntry,
  type ItineraryDay,
  type ItineraryTransportCost,
  type UpdateActivityPayload,
} from "@/lib/api";
import { CurrencySelect } from "../CurrencySelect";
import { BUDGET_CATEGORY_LABELS, describeApiError, formatDayDate } from "../itinerary-helpers";
import { CitySelect } from "./CitySelect";

/*
 * Inline planner forms (ITN-05, ITN-10, ITN-14, ITN-16). They check what the
 * backend checks so mistakes show next to the field, and they surface the
 * backend's own messages when it still says no (GEN-13, GEN-16).
 */

const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Parses a non-negative money amount with up to 2 decimals (ITN-14). */
function parseAmount(raw: string): number | null | "invalid" {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!AMOUNT_PATTERN.test(trimmed)) return "invalid";
  return Number(trimmed);
}

const AMOUNT_MESSAGE = "Enter an amount of 0 or more, with at most 2 decimals.";

function FormShell({
  title,
  onSubmit,
  onCancel,
  submitLabel,
  pending,
  formError,
  children,
}: {
  title: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
  submitLabel: string;
  pending: boolean;
  formError: string | null;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <form className="itn-inline-form" onSubmit={onSubmit} noValidate aria-labelledby={headingId}>
      <h5 id={headingId} className="itn-block-title">
        {title}
      </h5>
      {children}
      {formError && (
        <p className="itn-form-error" role="alert">
          {formError}
        </p>
      )}
      <div className="itn-form-actions">
        <Button
          type="submit"
          size="sm"
          disabled={pending}
          status={pending ? "pending" : "idle"}
          pendingLabel="Saving…"
        >
          {submitLabel}
        </Button>
        <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Runs a save, keeping the form open with the backend's message if it fails. */
function useSubmit(fallback: string) {
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async (action: () => Promise<void>) => {
    if (pending) return;
    setPending(true);
    setFormError(null);
    try {
      await action();
    } catch (err) {
      setFormError(describeApiError(err, fallback));
    } finally {
      setPending(false);
    }
  };

  return { pending, formError, submit };
}

// ---------------------------------------------------------------- days (ITN-05)

export interface DayFormValues {
  cityId: string;
  notes: string;
}

export function DayForm({
  title,
  submitLabel,
  initial,
  preferredCountries,
  onSubmit,
  onCancel,
}: {
  title: string;
  submitLabel: string;
  initial: DayFormValues;
  preferredCountries: string[];
  onSubmit: (values: DayFormValues) => Promise<void>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState(initial);
  const [cityError, setCityError] = useState<string | undefined>(undefined);
  const { pending, formError, submit } = useSubmit("The day could not be saved. Try again.");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!values.cityId) {
      setCityError("Choose the city for this day.");
      return;
    }
    void submit(() => onSubmit({ cityId: values.cityId, notes: values.notes.trim() }));
  };

  return (
    <FormShell
      title={title}
      submitLabel={submitLabel}
      onSubmit={handleSubmit}
      onCancel={onCancel}
      pending={pending}
      formError={formError}
    >
      <CitySelect
        label="City"
        value={values.cityId}
        onChange={(cityId) => {
          setValues((previous) => ({ ...previous, cityId }));
          setCityError(undefined);
        }}
        preferredCountries={preferredCountries}
        error={cityError}
        disabled={pending}
      />
      <Textarea
        label="Notes"
        value={values.notes}
        onChange={(event) => setValues((previous) => ({ ...previous, notes: event.target.value }))}
        maxLength={DAY_NOTES_MAX_LENGTH}
        showCounter
        rows={3}
        hint="Optional"
        disabled={pending}
      />
    </FormShell>
  );
}

// ---------------------------------------------------------------- activities (ITN-10)

type ActivityErrors = Partial<Record<"name" | "time" | "cost" | "currency", string>>;

export function ActivityForm({
  activity,
  defaultCurrency,
  onCreate,
  onUpdate,
  onCancel,
}: {
  activity?: ItineraryActivity;
  defaultCurrency: string;
  onCreate?: (payload: CreateActivityPayload) => Promise<void>;
  onUpdate?: (payload: UpdateActivityPayload) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(activity?.name ?? "");
  const [description, setDescription] = useState(activity?.description ?? "");
  const [time, setTime] = useState(activity?.time ?? "");
  const [cost, setCost] = useState(activity?.cost !== null && activity?.cost !== undefined ? String(activity.cost) : "");
  const [currency, setCurrency] = useState(activity?.currency ?? defaultCurrency);
  const [errors, setErrors] = useState<ActivityErrors>({});
  const { pending, formError, submit } = useSubmit("The activity could not be saved. Try again.");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: ActivityErrors = {};
    const trimmedName = name.trim();
    if (!trimmedName) nextErrors.name = "Name the activity.";
    if (time && !TIME_PATTERN.test(time)) nextErrors.time = "Use a 24-hour time such as 09:30.";
    const amount = parseAmount(cost);
    if (amount === "invalid") nextErrors.cost = AMOUNT_MESSAGE;
    if (typeof amount === "number" && !/^[A-Z]{3}$/.test(currency)) {
      nextErrors.currency = "Choose the currency of the cost.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || amount === "invalid") return;

    const hasCost = typeof amount === "number";
    if (activity && onUpdate) {
      void submit(() =>
        onUpdate({
          name: trimmedName,
          description: description.trim(),
          time: time || null,
          cost: hasCost ? amount : null,
          currency: hasCost ? currency : null,
        }),
      );
    } else if (onCreate) {
      void submit(() =>
        onCreate({
          name: trimmedName,
          description: description.trim() || undefined,
          time: time || undefined,
          cost: hasCost ? amount : undefined,
          currency: hasCost ? currency : undefined,
        }),
      );
    }
  };

  return (
    <FormShell
      title={activity ? "Edit activity" : "New activity"}
      submitLabel={activity ? "Save activity" : "Add activity"}
      onSubmit={handleSubmit}
      onCancel={onCancel}
      pending={pending}
      formError={formError}
    >
      <Input
        label="Name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={ACTIVITY_NAME_MAX_LENGTH}
        hint={`${name.trim().length} / ${ACTIVITY_NAME_MAX_LENGTH} characters`}
        error={errors.name}
        required
        disabled={pending}
        disableNativeValidation
      />
      <Textarea
        label="Description"
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        maxLength={ACTIVITY_DESCRIPTION_MAX_LENGTH}
        showCounter
        rows={3}
        hint="Optional"
        disabled={pending}
      />
      <div className="itn-form-grid itn-form-grid-3">
        <Input
          label="Time"
          type="time"
          value={time}
          onChange={(event) => setTime(event.target.value)}
          hint="Optional"
          error={errors.time}
          disabled={pending}
          disableNativeValidation
        />
        <Input
          label="Cost"
          inputMode="decimal"
          value={cost}
          onChange={(event) => setCost(event.target.value)}
          placeholder="0.00"
          hint="Optional"
          error={errors.cost}
          disabled={pending}
          disableNativeValidation
        />
        <CurrencySelect
          label="Currency"
          value={currency}
          onChange={setCurrency}
          hint="Needed when there is a cost"
          error={errors.currency}
          disabled={pending}
        />
      </div>
    </FormShell>
  );
}

// ---------------------------------------------------------------- budget entries (ITN-14)

type BudgetErrors = Partial<Record<"amount" | "currency", string>>;

export function BudgetEntryForm({
  entry,
  defaultCurrency,
  onSubmit,
  onCancel,
}: {
  entry?: ItineraryBudgetEntry;
  defaultCurrency: string;
  onSubmit: (payload: CreateBudgetPayload) => Promise<void>;
  onCancel: () => void;
}) {
  const [category, setCategory] = useState<BudgetCategory>(entry?.category ?? "food");
  const [amount, setAmount] = useState(entry ? String(entry.amount) : "");
  const [currency, setCurrency] = useState(entry?.currency ?? defaultCurrency);
  const [note, setNote] = useState(entry?.note ?? "");
  const [errors, setErrors] = useState<BudgetErrors>({});
  const { pending, formError, submit } = useSubmit("The budget entry could not be saved. Try again.");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: BudgetErrors = {};
    const parsed = parseAmount(amount);
    if (parsed === null || parsed === "invalid") nextErrors.amount = AMOUNT_MESSAGE;
    if (!/^[A-Z]{3}$/.test(currency)) nextErrors.currency = "Choose a currency.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || typeof parsed !== "number") return;

    void submit(() =>
      onSubmit({ category, amount: parsed, currency, note: note.trim() }),
    );
  };

  return (
    <FormShell
      title={entry ? "Edit budget entry" : "New budget entry"}
      submitLabel={entry ? "Save entry" : "Add entry"}
      onSubmit={handleSubmit}
      onCancel={onCancel}
      pending={pending}
      formError={formError}
    >
      <div className="itn-form-grid itn-form-grid-3">
        <Select
          label="Category"
          value={category}
          onChange={(event) => setCategory(event.target.value as BudgetCategory)}
          options={BUDGET_CATEGORIES.map((value) => ({
            value,
            label: BUDGET_CATEGORY_LABELS[value],
          }))}
          disabled={pending}
        />
        <Input
          label="Amount"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          placeholder="0.00"
          error={errors.amount}
          required
          disabled={pending}
          disableNativeValidation
        />
        <CurrencySelect
          label="Currency"
          value={currency}
          onChange={setCurrency}
          error={errors.currency}
          disabled={pending}
          required
        />
      </div>
      <Input
        label="Note"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        maxLength={BUDGET_NOTE_MAX_LENGTH}
        hint={`Optional · ${note.trim().length} / ${BUDGET_NOTE_MAX_LENGTH} characters`}
        disabled={pending}
        disableNativeValidation
      />
    </FormShell>
  );
}

// ---------------------------------------------------------------- transport costs (ITN-16)

type TransportErrors = Partial<
  Record<"mode" | "fromCityId" | "toCityId" | "amount" | "currency" | "dayId", string>
>;

export function TransportCostForm({
  cost,
  dayId,
  days,
  preferredCountries,
  defaultFromCityId,
  defaultCurrency,
  onSubmit,
  onCancel,
}: {
  cost?: ItineraryTransportCost;
  dayId: string;
  days: ItineraryDay[];
  preferredCountries: string[];
  defaultFromCityId: string;
  defaultCurrency: string;
  onSubmit: (payload: CreateTransportCostPayload) => Promise<void>;
  onCancel: () => void;
}) {
  const [mode, setMode] = useState(cost?.mode ?? "");
  const [fromCityId, setFromCityId] = useState(cost?.fromCity.id ?? defaultFromCityId);
  const [toCityId, setToCityId] = useState(cost?.toCity.id ?? "");
  const [amount, setAmount] = useState(cost ? String(cost.amount) : "");
  const [currency, setCurrency] = useState(cost?.currency ?? defaultCurrency);
  const [selectedDayId, setSelectedDayId] = useState(cost?.dayId ?? dayId);
  const [errors, setErrors] = useState<TransportErrors>({});
  const { pending, formError, submit } = useSubmit("The transport cost could not be saved. Try again.");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: TransportErrors = {};
    const parsed = parseAmount(amount);
    if (!mode.trim()) nextErrors.mode = "Say how you travel, for example train or ferry.";
    if (!fromCityId) nextErrors.fromCityId = "Choose where you leave from.";
    if (!toCityId) nextErrors.toCityId = "Choose where you arrive.";
    if (parsed === null || parsed === "invalid") nextErrors.amount = AMOUNT_MESSAGE;
    if (!/^[A-Z]{3}$/.test(currency)) nextErrors.currency = "Choose a currency.";
    if (!selectedDayId) nextErrors.dayId = "Choose the day of travel.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || typeof parsed !== "number") return;

    void submit(() =>
      onSubmit({
        mode: mode.trim(),
        fromCityId,
        toCityId,
        amount: parsed,
        currency,
        dayId: selectedDayId,
      }),
    );
  };

  return (
    <FormShell
      title={cost ? "Edit transport cost" : "New transport cost"}
      submitLabel={cost ? "Save transport" : "Add transport"}
      onSubmit={handleSubmit}
      onCancel={onCancel}
      pending={pending}
      formError={formError}
    >
      <div className="itn-form-grid">
        <Input
          label="Mode"
          value={mode}
          onChange={(event) => setMode(event.target.value)}
          maxLength={TRANSPORT_MODE_MAX_LENGTH}
          placeholder="Train, bus, ferry…"
          error={errors.mode}
          required
          disabled={pending}
          disableNativeValidation
        />
        <Select
          label="Day of travel"
          value={selectedDayId}
          onChange={(event) => setSelectedDayId(event.target.value)}
          options={days.map((day) => ({
            value: day.id,
            label: `Day ${day.dayNumber} · ${formatDayDate(day.date)} · ${day.city.name}`,
          }))}
          error={errors.dayId}
          disabled={pending}
        />
        <CitySelect
          label="From"
          value={fromCityId}
          onChange={setFromCityId}
          preferredCountries={preferredCountries}
          error={errors.fromCityId}
          disabled={pending}
        />
        <CitySelect
          label="To"
          value={toCityId}
          onChange={setToCityId}
          preferredCountries={preferredCountries}
          error={errors.toCityId}
          disabled={pending}
        />
        <Input
          label="Amount"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          placeholder="0.00"
          error={errors.amount}
          required
          disabled={pending}
          disableNativeValidation
        />
        <CurrencySelect
          label="Currency"
          value={currency}
          onChange={setCurrency}
          error={errors.currency}
          disabled={pending}
          required
        />
      </div>
    </FormShell>
  );
}
