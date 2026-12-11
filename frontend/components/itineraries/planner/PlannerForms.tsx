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

const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function parseAmount(raw: string): number | null | "invalid" {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const normalized = trimmed.replace(/[\p{Sc},\s]/gu, "");
  if (!AMOUNT_PATTERN.test(normalized)) {
    return "invalid";
  }
  return Number(normalized);
}

const AMOUNT_MESSAGE = "Enter an amount of 0 or more, with at most 2 decimals.";

export type FormHeadingLevel = "h3" | "h4" | "h5";

interface FormShellProps {
  title: string;
  headingAs?: FormHeadingLevel;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
  submitLabel: string;
  pending: boolean;
  formError: string | null;
  children: ReactNode;
}

function FormShell({
  title,
  headingAs = "h5",
  onSubmit,
  onCancel,
  submitLabel,
  pending,
  formError,
  children,
}: FormShellProps) {
  const headingId = useId();
  const HeadingTag = headingAs;
  let submitStatus: "pending" | "idle";
  if (pending) {
    submitStatus = "pending";
  } else {
    submitStatus = "idle";
  }
  return (
    <form className="itn-inline-form" onSubmit={onSubmit} noValidate aria-labelledby={headingId}>
      <HeadingTag id={headingId} className="itn-block-title">
        {title}
      </HeadingTag>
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
          status={submitStatus}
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

function useSubmit(fallback: string) {
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async (action: () => Promise<void>) => {
    if (pending) {
      return;
    }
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

export interface DayFormValues {
  cityId: string;
  notes: string;
}

export interface DayFormProps {
  title: string;
  headingAs?: FormHeadingLevel;
  submitLabel: string;
  initial: DayFormValues;
  preferredCountries: string[];
  onSubmit: (values: DayFormValues) => Promise<void>;
  onCancel: () => void;
}

export function DayForm({
  title,
  headingAs,
  submitLabel,
  initial,
  preferredCountries,
  onSubmit,
  onCancel,
}: DayFormProps) {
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
      headingAs={headingAs}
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

type ActivityErrors = Partial<Record<"name" | "time" | "cost" | "currency", string>>;

export interface ActivityFormProps {
  activity?: ItineraryActivity;
  defaultCurrency: string;
  onCreate?: (payload: CreateActivityPayload) => Promise<void>;
  onUpdate?: (payload: UpdateActivityPayload) => Promise<void>;
  onCancel: () => void;
}

export function ActivityForm({
  activity,
  defaultCurrency,
  onCreate,
  onUpdate,
  onCancel,
}: ActivityFormProps) {
  const [name, setName] = useState(activity?.name ?? "");
  const [description, setDescription] = useState(activity?.description ?? "");
  const [time, setTime] = useState(activity?.time ?? "");
  const [cost, setCost] = useState(() => {
    if (activity?.cost !== null && activity?.cost !== undefined) {
      return String(activity.cost);
    }
    return "";
  });
  const [currency, setCurrency] = useState(activity?.currency ?? defaultCurrency);
  const [errors, setErrors] = useState<ActivityErrors>({});
  const { pending, formError, submit } = useSubmit("The activity could not be saved. Try again.");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: ActivityErrors = {};
    const trimmedName = name.trim();
    if (!trimmedName) {
      nextErrors.name = "Name the activity.";
    }
    if (time && !TIME_PATTERN.test(time)) {
      nextErrors.time = "Use a 24-hour time such as 09:30.";
    }
    const amount = parseAmount(cost);
    if (amount === "invalid") {
      nextErrors.cost = AMOUNT_MESSAGE;
    }
    if (typeof amount === "number" && !/^[A-Z]{3}$/.test(currency)) {
      nextErrors.currency = "Choose the currency of the cost.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || amount === "invalid") {
      return;
    }

    if (activity && onUpdate) {
      let resolvedCost: number | null = null;
      let resolvedCurrency: string | null = null;
      if (typeof amount === "number") {
        resolvedCost = amount;
        resolvedCurrency = currency;
      }
      void submit(() =>
        onUpdate({
          name: trimmedName,
          description: description.trim(),
          time: time || null,
          cost: resolvedCost,
          currency: resolvedCurrency,
        }),
      );
    } else if (onCreate) {
      let resolvedCost: number | undefined;
      let resolvedCurrency: string | undefined;
      if (typeof amount === "number") {
        resolvedCost = amount;
        resolvedCurrency = currency;
      }
      void submit(() =>
        onCreate({
          name: trimmedName,
          description: description.trim() || undefined,
          time: time || undefined,
          cost: resolvedCost,
          currency: resolvedCurrency,
        }),
      );
    }
  };

  let formTitle: string;
  let submitLabel: string;
  if (activity) {
    formTitle = "Edit activity";
    submitLabel = "Save activity";
  } else {
    formTitle = "New activity";
    submitLabel = "Add activity";
  }

  return (
    <FormShell
      title={formTitle}
      submitLabel={submitLabel}
      onSubmit={handleSubmit}
      onCancel={onCancel}
      pending={pending}
      formError={formError}
    >
      <Input
        label="Name"
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          setErrors((previous) => ({ ...previous, name: undefined }));
        }}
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
          onChange={(event) => {
            setTime(event.target.value);
            setErrors((previous) => ({ ...previous, time: undefined }));
          }}
          hint="Optional"
          error={errors.time}
          disabled={pending}
          disableNativeValidation
        />
        <Input
          label="Cost"
          inputMode="decimal"
          value={cost}
          onChange={(event) => {
            setCost(event.target.value);
            setErrors((previous) => ({ ...previous, cost: undefined }));
          }}
          placeholder="0.00"
          hint="Optional"
          error={errors.cost}
          disabled={pending}
          disableNativeValidation
        />
        <CurrencySelect
          label="Currency"
          value={currency}
          onChange={(next) => {
            setCurrency(next);
            setErrors((previous) => ({ ...previous, currency: undefined }));
          }}
          hint="Needed when there is a cost"
          error={errors.currency}
          disabled={pending}
        />
      </div>
    </FormShell>
  );
}

type BudgetErrors = Partial<Record<"amount" | "currency", string>>;

export interface BudgetEntryFormProps {
  entry?: ItineraryBudgetEntry;
  defaultCurrency: string;
  onSubmit: (payload: CreateBudgetPayload) => Promise<void>;
  onCancel: () => void;
}

export function BudgetEntryForm({
  entry,
  defaultCurrency,
  onSubmit,
  onCancel,
}: BudgetEntryFormProps) {
  const [category, setCategory] = useState<BudgetCategory>(entry?.category ?? "food");
  const [amount, setAmount] = useState(() => {
    if (entry) {
      return String(entry.amount);
    }
    return "";
  });
  const [currency, setCurrency] = useState(entry?.currency ?? defaultCurrency);
  const [note, setNote] = useState(entry?.note ?? "");
  const [errors, setErrors] = useState<BudgetErrors>({});
  const { pending, formError, submit } = useSubmit("The budget entry could not be saved. Try again.");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: BudgetErrors = {};
    const parsed = parseAmount(amount);
    if (parsed === null || parsed === "invalid") {
      nextErrors.amount = AMOUNT_MESSAGE;
    }
    if (!/^[A-Z]{3}$/.test(currency)) {
      nextErrors.currency = "Choose a currency.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || typeof parsed !== "number") {
      return;
    }

    void submit(() =>
      onSubmit({ category, amount: parsed, currency, note: note.trim() }),
    );
  };

  let formTitle: string;
  let submitLabel: string;
  if (entry) {
    formTitle = "Edit budget entry";
    submitLabel = "Save entry";
  } else {
    formTitle = "New budget entry";
    submitLabel = "Add entry";
  }

  return (
    <FormShell
      title={formTitle}
      submitLabel={submitLabel}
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
          onChange={(event) => {
            setAmount(event.target.value);
            setErrors((previous) => ({ ...previous, amount: undefined }));
          }}
          placeholder="0.00"
          error={errors.amount}
          required
          disabled={pending}
          disableNativeValidation
        />
        <CurrencySelect
          label="Currency"
          value={currency}
          onChange={(next) => {
            setCurrency(next);
            setErrors((previous) => ({ ...previous, currency: undefined }));
          }}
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

type TransportErrors = Partial<
  Record<"mode" | "fromCityId" | "toCityId" | "amount" | "currency" | "dayId", string>
>;

export interface TransportCostFormProps {
  cost?: ItineraryTransportCost;
  dayId: string;
  days: ItineraryDay[];
  preferredCountries: string[];
  defaultFromCityId: string;
  defaultCurrency: string;
  onSubmit: (payload: CreateTransportCostPayload) => Promise<void>;
  onCancel: () => void;
}

export function TransportCostForm({
  cost,
  dayId,
  days,
  preferredCountries,
  defaultFromCityId,
  defaultCurrency,
  onSubmit,
  onCancel,
}: TransportCostFormProps) {
  const [mode, setMode] = useState(cost?.mode ?? "");
  const [fromCityId, setFromCityId] = useState(cost?.fromCity.id ?? defaultFromCityId);
  const [toCityId, setToCityId] = useState(cost?.toCity.id ?? "");
  const [amount, setAmount] = useState(() => {
    if (cost) {
      return String(cost.amount);
    }
    return "";
  });
  const [currency, setCurrency] = useState(cost?.currency ?? defaultCurrency);
  const [selectedDayId, setSelectedDayId] = useState(cost?.dayId ?? dayId);
  const [errors, setErrors] = useState<TransportErrors>({});
  const { pending, formError, submit } = useSubmit("The transport cost could not be saved. Try again.");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: TransportErrors = {};
    const parsed = parseAmount(amount);
    if (!mode.trim()) {
      nextErrors.mode = "Say how you travel, for example train or ferry.";
    }
    if (!fromCityId) {
      nextErrors.fromCityId = "Choose where you leave from.";
    }
    if (!toCityId) {
      nextErrors.toCityId = "Choose where you arrive.";
    }
    if (parsed === null || parsed === "invalid") {
      nextErrors.amount = AMOUNT_MESSAGE;
    }
    if (!/^[A-Z]{3}$/.test(currency)) {
      nextErrors.currency = "Choose a currency.";
    }
    if (!selectedDayId) {
      nextErrors.dayId = "Choose the day of travel.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || typeof parsed !== "number") {
      return;
    }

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

  let formTitle: string;
  let submitLabel: string;
  if (cost) {
    formTitle = "Edit transport cost";
    submitLabel = "Save transport";
  } else {
    formTitle = "New transport cost";
    submitLabel = "Add transport";
  }

  return (
    <FormShell
      title={formTitle}
      submitLabel={submitLabel}
      onSubmit={handleSubmit}
      onCancel={onCancel}
      pending={pending}
      formError={formError}
    >
      <div className="itn-form-grid">
        <Input
          label="Mode"
          value={mode}
          onChange={(event) => {
            setMode(event.target.value);
            setErrors((previous) => ({ ...previous, mode: undefined }));
          }}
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
          onChange={(event) => {
            setSelectedDayId(event.target.value);
            setErrors((previous) => ({ ...previous, dayId: undefined }));
          }}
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
          onChange={(next) => {
            setFromCityId(next);
            setErrors((previous) => ({ ...previous, fromCityId: undefined }));
          }}
          preferredCountries={preferredCountries}
          error={errors.fromCityId}
          disabled={pending}
        />
        <CitySelect
          label="To"
          value={toCityId}
          onChange={(next) => {
            setToCityId(next);
            setErrors((previous) => ({ ...previous, toCityId: undefined }));
          }}
          preferredCountries={preferredCountries}
          error={errors.toCityId}
          disabled={pending}
        />
        {fromCityId && fromCityId === toCityId && (
          <p className="meta-text" role="status">Both locations are in the same city.</p>
        )}
        <Input
          label="Amount"
          inputMode="decimal"
          value={amount}
          onChange={(event) => {
            setAmount(event.target.value);
            setErrors((previous) => ({ ...previous, amount: undefined }));
          }}
          placeholder="0.00"
          error={errors.amount}
          required
          disabled={pending}
          disableNativeValidation
        />
        <CurrencySelect
          label="Currency"
          value={currency}
          onChange={(next) => {
            setCurrency(next);
            setErrors((previous) => ({ ...previous, currency: undefined }));
          }}
          error={errors.currency}
          disabled={pending}
          required
        />
      </div>
    </FormShell>
  );
}
