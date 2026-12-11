"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  Button,
  Dialog,
  FieldError,
  Input,
  useToast,
} from "@/components/ui";
import { DropdownSelect, LocalDateTimePicker } from "../shared";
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
  const [airports, setAirports] = useState<AirportItem[]>([]);
  const [flightNumber, setFlightNumber] = useState("");
  const [depAirportId, setDepAirportId] = useState("");
  const [arrAirportId, setArrAirportId] = useState("");
  const [depLocalTime, setDepLocalTime] = useState("");
  const [arrLocalTime, setArrLocalTime] = useState("");
  const [maxBagWeight, setMaxBagWeight] = useState("32");
  const [cabins, setCabins] = useState<CabinDraft[]>([defaultCabinDraft()]);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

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
    setCabins((prev) => [
      ...prev,
      {
        id: `cabin-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: nextType,
        seatPriceDollars: defaultSeatPrice,
        firstRow: "1",
        lastRow: "5",
        layout: "AB-CD",
        freeBagCount: "2",
        freeBagWeight: "32",
      },
    ]);
  };

  const handleCabinChange = (
    id: string,
    field: keyof CabinDraft,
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
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!airline) {
      return;
    }

    const errs: Record<string, string> = {};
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
    if (!depLocalTime) {
      errs.depTime = "Enter departure local date and time.";
    }
    if (!arrLocalTime) {
      errs.arrTime = "Enter arrival local date and time.";
    }
    const maxBag = Number(maxBagWeight);
    if (!Number.isInteger(maxBag) || maxBag < 1 || maxBag > 50) {
      errs.maxBagWeight = "Max bag weight must be a whole number (1–50 kg).";
    }

    const usedNames = new Set<CabinType>();
    const parsedCabins: CreateCabinPayload[] = [];
    if (cabins.length === 0) {
      errs.cabins = "Add at least one cabin.";
    } else {
      for (const c of cabins) {
        if (usedNames.has(c.name)) {
          errs.cabins = `Cabin "${c.name}" can only be used once per flight.`;
          break;
        }
        usedNames.add(c.name);
        const priceCents = Math.round(Number(c.seatPriceDollars) * 100);
        const firstRow = Number(c.firstRow);
        const lastRow = Number(c.lastRow);
        const freeBags = Number(c.freeBagCount);
        const freeWeight = Number(c.freeBagWeight);
        const layout = c.layout.trim().toUpperCase();

        if (!Number.isFinite(priceCents) || priceCents <= 0) {
          errs.cabins = `Cabin ${c.name}: price must be greater than 0.`;
          break;
        }
        if (
          !Number.isInteger(firstRow) ||
          !Number.isInteger(lastRow) ||
          firstRow < 1 ||
          lastRow < firstRow
        ) {
          errs.cabins = `Cabin ${c.name}: last row must be >= first row (>= 1).`;
          break;
        }
        if (!/^[A-Z]+(?:-[A-Z]+)*$/.test(layout)) {
          errs.cabins = `Cabin ${c.name}: layout must use uppercase groups separated by "-" (e.g. ABC-DEF).`;
          break;
        }
        if (!Number.isInteger(freeBags) || freeBags < 0) {
          errs.cabins = `Cabin ${c.name}: free bags must be >= 0.`;
          break;
        }
        if (
          !Number.isInteger(freeWeight) ||
          freeWeight < 0 ||
          freeWeight > maxBag
        ) {
          errs.cabins = `Cabin ${c.name}: bag weight must be 0 to ${maxBag} kg.`;
          break;
        }
        const seatCount = (lastRow - firstRow + 1) * countSeatsPerRow(layout);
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

    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    setFormErrors({});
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
      toast(`Flight ${airline.iataCode}${flightNumber.trim()} created.`);
      setFlightNumber("");
      setDepLocalTime("");
      setArrLocalTime("");
      setCabins([defaultCabinDraft()]);
      onOpenChange(false);
      onCreated();
    } catch (err) {
      if (err instanceof ApiError) {
        toast(err.message);
      } else {
        toast("Could not create flight.");
      }
    } finally {
      setSubmitting(false);
    }
  };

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
      onOpenChange={onOpenChange}
      variant="drawer"
      label="New Scheduled Flight"
      title="Create Flight"
      lightDismiss={!submitting}
    >
      <form
        className="role-form-stack"
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div className="role-form-grid-2">
          <Input
            label="Flight number (1–4 digits)"
            placeholder="e.g. 775"
            value={flightNumber}
            onChange={(e) => setFlightNumber(e.target.value)}
            error={formErrors.number}
            disableNativeValidation
          />
          <Input
            type="number"
            label="Max bag weight (kg)"
            min={1}
            max={50}
            value={maxBagWeight}
            onChange={(e) => setMaxBagWeight(e.target.value)}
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
            onChange={setDepAirportId}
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
            onChange={setArrAirportId}
            error={formErrors.arrAirport}
          />
        </div>

        <div className="role-form-grid-2">
          <LocalDateTimePicker
            label="Departure local time"
            hint={depTimeHint}
            value={depLocalTime}
            onChange={setDepLocalTime}
            error={formErrors.depTime}
          />
          <LocalDateTimePicker
            label="Arrival local time"
            hint={arrTimeHint}
            value={arrLocalTime}
            onChange={setArrLocalTime}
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

          {cabins.map((cabin, idx) => (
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
                    onClick={() =>
                      setCabins((prev) =>
                        prev.filter((c) => c.id !== cabin.id),
                      )
                    }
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
                  disableNativeValidation
                />
              </div>
              <div className="role-form-grid-2">
                <Input
                  type="number"
                  min={0}
                  label="Free bags"
                  value={cabin.freeBagCount}
                  onChange={(e) =>
                    handleCabinChange(cabin.id, "freeBagCount", e.target.value)
                  }
                  disableNativeValidation
                />
                <Input
                  type="number"
                  min={0}
                  label="Max weight per bag (kg)"
                  value={cabin.freeBagWeight}
                  onChange={(e) =>
                    handleCabinChange(cabin.id, "freeBagWeight", e.target.value)
                  }
                  disableNativeValidation
                />
              </div>
            </div>
          ))}
          <FieldError message={formErrors.cabins} />
        </div>

        <div className="role-actions-row pt-2">
          <Button
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            status={submitStatus}
            pendingLabel="Creating…"
          >
            Create flight
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
