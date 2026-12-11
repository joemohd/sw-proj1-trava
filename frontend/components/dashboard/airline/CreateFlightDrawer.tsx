"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  Button,
  Dialog,
  FieldError,
  Input,
  useToast,
} from "@/components/ui";
import {
  DropdownSelect,
  focusFirstInvalidField,
  LocalDateTimePicker,
} from "../shared";
import {
  ApiError,
  CABIN_TYPES,
  createFlight,
  listAllAirports,
  type AirportItem,
  type CabinType,
  type CreateCabinPayload,
  type MyAirlineProfile,
} from "@/lib/api";

interface CabinDraft {
  id: string;
  name: CabinType;
  seatPriceDollars: string;
  firstRow: string;
  lastRow: string;
  layout: string;
  freeBagCount: string;
  freeBagWeight: string;
}

interface CabinFieldErrors {
  name?: string;
  seatPriceDollars?: string;
  firstRow?: string;
  lastRow?: string;
  layout?: string;
  freeBagCount?: string;
  freeBagWeight?: string;
}

function defaultCabinDraft(): CabinDraft {
  return {
    id: "cabin-initial",
    name: "Economy",
    seatPriceDollars: "250",
    firstRow: "10",
    lastRow: "30",
    layout: "ABC-DEF",
    freeBagCount: "1",
    freeBagWeight: "23",
  };
}

function countSeatsPerRow(layout: string): number {
  return layout.replace(/-/g, "").length;
}

function computeCabinSeatSummary(
  firstRowText: string,
  lastRowText: string,
  layoutText: string,
): string {
  const firstRow = Number(firstRowText);
  const lastRow = Number(lastRowText);
  const normalizedLayout = layoutText.trim().toUpperCase();
  if (
    !Number.isInteger(firstRow) ||
    !Number.isInteger(lastRow) ||
    firstRow < 1 ||
    lastRow < firstRow ||
    !/^[A-Z]+(?:-[A-Z]+)*$/.test(normalizedLayout)
  ) {
    return "Enter valid row numbers and layout to compute seat capacity.";
  }
  const rows = lastRow - firstRow + 1;
  const seatsPerRow = countSeatsPerRow(normalizedLayout);
  const totalSeats = rows * seatsPerRow;
  let rowWord = "rows";
  if (rows === 1) {
    rowWord = "row";
  }
  let seatWord = "seats";
  if (totalSeats === 1) {
    seatWord = "seat";
  }
  return `Seat capacity: ${rows} ${rowWord} × ${seatsPerRow} seats/row = ${totalSeats} ${seatWord}`;
}

function getLocalTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

interface ParsedLocalDateTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

function parseLocalDateTimeValue(value: string): ParsedLocalDateTime | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }
  return { year, month, day, hour, minute };
}

function getTimeZoneOffsetMs(epochMs: number, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(new Date(epochMs));
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = Number(part.value);
    }
  }
  const asUtc = Date.UTC(
    map.year,
    map.month - 1,
    map.day,
    map.hour,
    map.minute,
    map.second,
  );
  return asUtc - epochMs;
}

function localDateTimeToEpochMs(
  localDateTime: string,
  timeZone?: string | null,
): number | null {
  const parsed = parseLocalDateTimeValue(localDateTime);
  if (!parsed) {
    return null;
  }
  if (!timeZone) {
    return new Date(
      parsed.year,
      parsed.month - 1,
      parsed.day,
      parsed.hour,
      parsed.minute,
      0,
      0,
    ).getTime();
  }
  try {
    const utcGuess = Date.UTC(
      parsed.year,
      parsed.month - 1,
      parsed.day,
      parsed.hour,
      parsed.minute,
      0,
    );
    const firstOffset = getTimeZoneOffsetMs(utcGuess, timeZone);
    const refined = utcGuess - firstOffset;
    const secondOffset = getTimeZoneOffsetMs(refined, timeZone);
    return utcGuess - secondOffset;
  } catch {
    return new Date(
      parsed.year,
      parsed.month - 1,
      parsed.day,
      parsed.hour,
      parsed.minute,
      0,
      0,
    ).getTime();
  }
}

export interface CreateFlightDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  airline: MyAirlineProfile | null;
  onCreated: () => void;
}

export function CreateFlightDrawer({
  open,
  onOpenChange,
  airline,
  onCreated,
}: CreateFlightDrawerProps) {
  const { toast } = useToast();
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [airports, setAirports] = useState<AirportItem[]>([]);
  const [flightNumber, setFlightNumber] = useState("");
  const [depAirportId, setDepAirportId] = useState("");
  const [arrAirportId, setArrAirportId] = useState("");
  const [depLocalTime, setDepLocalTime] = useState("");
  const [arrLocalTime, setArrLocalTime] = useState("");
  const [maxBagWeight, setMaxBagWeight] = useState("32");
  const [cabins, setCabins] = useState<CabinDraft[]>([defaultCabinDraft()]);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [cabinErrors, setCabinErrors] = useState<
    Record<string, CabinFieldErrors>
  >({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setFlightNumber("");
      setDepAirportId("");
      setArrAirportId("");
      setDepLocalTime("");
      setArrLocalTime("");
      setMaxBagWeight("32");
      setCabins([defaultCabinDraft()]);
      setFormErrors({});
      setCabinErrors({});
      setSubmitError(null);
    }
    onOpenChange(nextOpen);
  };

  const clearFormError = (field: string) => {
    setFormErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const clearCabinFieldError = (
    cabinId: string,
    field: keyof CabinFieldErrors,
  ) => {
    setCabinErrors((prev) => {
      const existing = prev[cabinId];
      if (!existing || !existing[field]) {
        return prev;
      }
      const nextRow: CabinFieldErrors = { ...existing };
      delete nextRow[field];
      const next = { ...prev };
      if (Object.keys(nextRow).length === 0) {
        delete next[cabinId];
      } else {
        next[cabinId] = nextRow;
      }
      return next;
    });
    clearFormError("cabins");
  };

  useEffect(() => {
    if (!open || airports.length > 0) {
      return;
    }
    const controller = new AbortController();
    listAllAirports({ signal: controller.signal })
      .then((all) => {
        if (!controller.signal.aborted) {
          setAirports(all);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [open, airports.length]);

  const depAirport = airports.find((a) => a.id === depAirportId);
  const arrAirport = airports.find((a) => a.id === arrAirportId);

  const handleAddCabin = () => {
    const used = new Set(cabins.map((c) => c.name));
    const nextType = CABIN_TYPES.find((t) => !used.has(t));
    if (!nextType) {
      return;
    }
    let defaultSeatPrice = "400";
    if (nextType === "Business") {
      defaultSeatPrice = "650";
    }
    let highestLastRow = 0;
    for (const existing of cabins) {
      const parsedLast = Number(existing.lastRow);
      if (Number.isInteger(parsedLast) && parsedLast > highestLastRow) {
        highestLastRow = parsedLast;
      }
    }
    const suggestedFirstRow = highestLastRow + 1;
    const suggestedLastRow = suggestedFirstRow + 4;

    setCabins((prev) => [
      ...prev,
      {
        id: `cabin-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: nextType,
        seatPriceDollars: defaultSeatPrice,
        firstRow: String(suggestedFirstRow),
        lastRow: String(suggestedLastRow),
        layout: "AB-CD",
        freeBagCount: "2",
        freeBagWeight: "32",
      },
    ]);
  };

  const handleCabinChange = (
    id: string,
    field: keyof CabinFieldErrors,
    value: string,
  ) => {
    setCabins((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          return { ...c, [field]: value };
        }
        return c;
      }),
    );
    clearCabinFieldError(id, field);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!airline) {
      return;
    }

    const errs: Record<string, string> = {};
    const nextCabinErrs: Record<string, CabinFieldErrors> = {};
    if (!/^\d{1,4}$/.test(flightNumber.trim())) {
      errs.number = "Flight number must be 1 to 4 digits (e.g. 123).";
    }
    if (!depAirportId) {
      errs.depAirport = "Select a departure airport.";
    }
    if (!arrAirportId) {
      errs.arrAirport = "Select an arrival airport.";
    }
    if (depAirportId && arrAirportId && depAirportId === arrAirportId) {
      errs.arrAirport = "Departure and arrival airports must be different.";
    }
    const depEpoch = localDateTimeToEpochMs(depLocalTime, depAirport?.timeZone);
    const arrEpoch = localDateTimeToEpochMs(arrLocalTime, arrAirport?.timeZone);
    if (!depLocalTime || depEpoch === null) {
      errs.depTime = "Enter departure local date and time.";
    } else if (depEpoch <= Date.now()) {
      errs.depTime = "Departure must be in the future.";
    }
    if (!arrLocalTime || arrEpoch === null) {
      errs.arrTime = "Enter arrival local date and time.";
    } else if (depEpoch !== null && arrEpoch <= depEpoch) {
      errs.arrTime = "Arrival must be after departure.";
    }
    const maxBag = Number(maxBagWeight);
    const validMaxBag = Number.isInteger(maxBag) && maxBag >= 1 && maxBag <= 50;
    if (!validMaxBag) {
      errs.maxBagWeight = "Max bag weight must be a whole number (1–50 kg).";
    }

    const usedNames = new Set<CabinType>();
    const parsedCabins: CreateCabinPayload[] = [];
    if (cabins.length === 0) {
      errs.cabins = "Add at least one cabin.";
    } else {
      for (const c of cabins) {
        const rowErr: CabinFieldErrors = {};
        if (usedNames.has(c.name)) {
          rowErr.name = `Cabin "${c.name}" can only be used once per flight.`;
        } else {
          usedNames.add(c.name);
        }
        const priceCents = Math.round(Number(c.seatPriceDollars) * 100);
        const firstRow = Number(c.firstRow);
        const lastRow = Number(c.lastRow);
        const freeBags = Number(c.freeBagCount);
        const freeWeight = Number(c.freeBagWeight);
        const layout = c.layout.trim().toUpperCase();

        if (
          c.seatPriceDollars.trim() === "" ||
          !Number.isFinite(priceCents) ||
          priceCents <= 0
        ) {
          rowErr.seatPriceDollars = "Price must be greater than $0.";
        }
        if (
          c.firstRow.trim() === "" ||
          !Number.isInteger(firstRow) ||
          firstRow < 1
        ) {
          rowErr.firstRow = "First row must be >= 1.";
        }
        if (
          c.lastRow.trim() === "" ||
          !Number.isInteger(lastRow) ||
          lastRow < 1
        ) {
          rowErr.lastRow = "Last row must be >= 1.";
        } else if (Number.isInteger(firstRow) && firstRow >= 1 && lastRow < firstRow) {
          rowErr.lastRow = "Last row must be >= first row.";
        }
        if (!/^[A-Z]+(?:-[A-Z]+)*$/.test(layout)) {
          rowErr.layout = 'Use uppercase groups separated by "-" (e.g. ABC-DEF).';
        }
        if (
          c.freeBagCount.trim() === "" ||
          !Number.isInteger(freeBags) ||
          freeBags < 0
        ) {
          rowErr.freeBagCount = "Free bags must be >= 0.";
        }
        const bagWeightCap = validMaxBag ? maxBag : 50;
        if (
          c.freeBagWeight.trim() === "" ||
          !Number.isInteger(freeWeight) ||
          freeWeight < 0 ||
          freeWeight > bagWeightCap
        ) {
          rowErr.freeBagWeight = `Bag weight must be 0 to ${bagWeightCap} kg.`;
        }

        if (Object.keys(rowErr).length > 0) {
          nextCabinErrs[c.id] = rowErr;
        } else {
          const seatCount =
            (lastRow - firstRow + 1) * countSeatsPerRow(layout);
          parsedCabins.push({
            name: c.name,
            seatPrice: priceCents,
            seatCount,
            freeBagCount: freeBags,
            freeBagWeight: freeWeight,
            firstRow,
            lastRow,
            layout,
          });
        }
      }
    }

    if (
      Object.keys(errs).length > 0 ||
      Object.keys(nextCabinErrs).length > 0
    ) {
      setFormErrors(errs);
      setCabinErrors(nextCabinErrs);
      focusFirstInvalidField(formRef.current);
      return;
    }

    setFormErrors({});
    setCabinErrors({});
    setSubmitError(null);
    setSubmitting(true);
    try {
      await createFlight({
        airlineId: airline.id,
        number: flightNumber.trim(),
        departureAirportId: depAirportId,
        departureLocalTime: depLocalTime.slice(0, 16),
        arrivalAirportId: arrAirportId,
        arrivalLocalTime: arrLocalTime.slice(0, 16),
        maxBagWeight: maxBag,
        cabins: parsedCabins,
      });
      toast(`Flight ${airline.iataCode}${flightNumber.trim()} created`);
      handleOpenChange(false);
      onCreated();
    } catch (err) {
      let message = "Could not create flight.";
      if (err instanceof ApiError) {
        message = err.message;
      }
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const todayIso = getLocalTodayIso();

  let depTimeHint = "Select departure airport first";
  if (depAirport) {
    depTimeHint = `Time zone: ${depAirport.timeZone ?? "Airport local"}`;
  }

  let arrTimeHint = "Select arrival airport first";
  if (arrAirport) {
    arrTimeHint = `Time zone: ${arrAirport.timeZone ?? "Airport local"}`;
  }

  let submitStatus: "pending" | "idle" = "idle";
  if (submitting) {
    submitStatus = "pending";
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      variant="drawer"
      label="New Scheduled Flight"
      title="Create Flight"
      lightDismiss={!submitting}
      dismissDisabled={submitting}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            status={submitStatus}
            pendingLabel="Creating…"
          >
            Create flight
          </Button>
        </>
      }
    >
      <form
        id={formId}
        ref={formRef}
        className="role-form-stack"
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
      >
        {submitError && (
          <div className="role-dialog-error" role="alert">
            {submitError}
          </div>
        )}
        <div className="role-form-grid-2">
          <Input
            label="Flight number (1–4 digits)"
            placeholder="e.g. 775"
            value={flightNumber}
            onChange={(e) => {
              setFlightNumber(e.target.value);
              clearFormError("number");
            }}
            error={formErrors.number}
            disableNativeValidation
          />
          <Input
            type="number"
            label="Max bag weight (kg)"
            min={1}
            max={50}
            value={maxBagWeight}
            onChange={(e) => {
              setMaxBagWeight(e.target.value);
              clearFormError("maxBagWeight");
            }}
            error={formErrors.maxBagWeight}
            disableNativeValidation
          />
        </div>

        <div className="role-form-grid-2">
          <DropdownSelect
            label="Departure airport"
            placeholder="Select departure airport"
            value={depAirportId}
            options={airports.map((a) => ({
              value: a.id,
              label: `${a.iataCode} — ${a.city?.name ?? a.name}`,
            }))}
            onChange={(val) => {
              setDepAirportId(val);
              clearFormError("depAirport");
              clearFormError("arrAirport");
            }}
            error={formErrors.depAirport}
          />
          <DropdownSelect
            label="Arrival airport"
            placeholder="Select arrival airport"
            value={arrAirportId}
            options={airports.map((a) => ({
              value: a.id,
              label: `${a.iataCode} — ${a.city?.name ?? a.name}`,
            }))}
            onChange={(val) => {
              setArrAirportId(val);
              clearFormError("arrAirport");
            }}
            error={formErrors.arrAirport}
          />
        </div>

        <div className="role-form-grid-2">
          <LocalDateTimePicker
            label="Departure local time"
            hint={depTimeHint}
            value={depLocalTime}
            minDate={todayIso}
            onChange={(val) => {
              setDepLocalTime(val);
              clearFormError("depTime");
              clearFormError("arrTime");
            }}
            error={formErrors.depTime}
          />
          <LocalDateTimePicker
            label="Arrival local time"
            hint={arrTimeHint}
            value={arrLocalTime}
            minDate={todayIso}
            onChange={(val) => {
              setArrLocalTime(val);
              clearFormError("arrTime");
            }}
            error={formErrors.arrTime}
          />
        </div>

        <div className="role-panel-recessed role-form-stack">
          <div className="flex items-center justify-between gap-2">
            <strong className="text-sm font-medium text-text-primary">
              Initial Cabins
            </strong>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={cabins.length >= CABIN_TYPES.length}
              onClick={handleAddCabin}
            >
              Add cabin
            </Button>
          </div>

          {cabins.map((cabin, idx) => {
            const rowErr = cabinErrors[cabin.id];
            const seatSummary = computeCabinSeatSummary(
              cabin.firstRow,
              cabin.lastRow,
              cabin.layout,
            );
            return (
              <div
                key={cabin.id}
                className="border border-border-subtle bg-bg-elevated p-3 role-form-stack"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-accent">
                    Cabin {idx + 1}
                  </span>
                  {cabins.length > 1 && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      aria-label={`Remove cabin ${idx + 1} (${cabin.name})`}
                      onClick={() => {
                        setCabins((prev) =>
                          prev.filter((c) => c.id !== cabin.id),
                        );
                        setCabinErrors((prev) => {
                          if (!prev[cabin.id]) {
                            return prev;
                          }
                          const next = { ...prev };
                          delete next[cabin.id];
                          return next;
                        });
                      }}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                <div className="role-form-grid-2">
                  <DropdownSelect
                    label="Cabin class"
                    value={cabin.name}
                    options={CABIN_TYPES.map((t) => ({ value: t, label: t }))}
                    onChange={(val) => handleCabinChange(cabin.id, "name", val)}
                    error={rowErr?.name}
                  />
                  <Input
                    type="number"
                    step="0.01"
                    min={1}
                    label="Price per seat (USD)"
                    value={cabin.seatPriceDollars}
                    onChange={(e) =>
                      handleCabinChange(
                        cabin.id,
                        "seatPriceDollars",
                        e.target.value,
                      )
                    }
                    error={rowErr?.seatPriceDollars}
                    disableNativeValidation
                  />
                </div>
                <div className="role-form-grid-3">
                  <Input
                    type="number"
                    min={1}
                    label="First row"
                    value={cabin.firstRow}
                    onChange={(e) =>
                      handleCabinChange(cabin.id, "firstRow", e.target.value)
                    }
                    error={rowErr?.firstRow}
                    disableNativeValidation
                  />
                  <Input
                    type="number"
                    min={1}
                    label="Last row"
                    value={cabin.lastRow}
                    onChange={(e) =>
                      handleCabinChange(cabin.id, "lastRow", e.target.value)
                    }
                    error={rowErr?.lastRow}
                    disableNativeValidation
                  />
                  <Input
                    label="Seat layout"
                    placeholder="ABC-DEF"
                    value={cabin.layout}
                    onChange={(e) =>
                      handleCabinChange(
                        cabin.id,
                        "layout",
                        e.target.value.toUpperCase(),
                      )
                    }
                    error={rowErr?.layout}
                    disableNativeValidation
                  />
                </div>
                <p className="role-cabin-summary">{seatSummary}</p>
                <div className="role-form-grid-2">
                  <Input
                    type="number"
                    min={0}
                    label="Free bags"
                    value={cabin.freeBagCount}
                    onChange={(e) =>
                      handleCabinChange(
                        cabin.id,
                        "freeBagCount",
                        e.target.value,
                      )
                    }
                    error={rowErr?.freeBagCount}
                    disableNativeValidation
                  />
                  <Input
                    type="number"
                    min={0}
                    label="Max weight per bag (kg)"
                    value={cabin.freeBagWeight}
                    onChange={(e) =>
                      handleCabinChange(
                        cabin.id,
                        "freeBagWeight",
                        e.target.value,
                      )
                    }
                    error={rowErr?.freeBagWeight}
                    disableNativeValidation
                  />
                </div>
              </div>
            );
          })}
          <FieldError message={formErrors.cabins} />
        </div>
      </form>
    </Dialog>
  );
}
