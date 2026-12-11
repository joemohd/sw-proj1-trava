"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Dialog, Input, useToast } from "@/components/ui";
import { DropdownSelect, focusFirstInvalidField } from "../shared";
import {
  addFlightCabin,
  ApiError,
  updateFlightCabin,
  type CabinType,
  type ModeratorCabinSummary,
} from "@/lib/api";

function countSeatsPerRow(layout: string): number {
  return layout.replace(/-/g, "").length;
}

function formatComputedSeats(
  firstRowText: string,
  lastRowText: string,
  layoutText: string,
): string | null {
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
    return null;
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
  return `${rows} ${rowWord} × ${seatsPerRow} seats/row = ${totalSeats} ${seatWord}`;
}

export interface AddCabinDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flightId: string;
  unusedCabinTypes: CabinType[];
  maxBagWeight: number;
  onSaved: () => void;
}

export function AddCabinDialog({
  open,
  onOpenChange,
  flightId,
  unusedCabinTypes,
  maxBagWeight,
  onSaved,
}: AddCabinDialogProps) {
  const { toast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState<CabinType>(
    unusedCabinTypes[0] ?? "Business",
  );
  const [price, setPrice] = useState("550");
  const [firstRow, setFirstRow] = useState("1");
  const [lastRow, setLastRow] = useState("4");
  const [layout, setLayout] = useState("AB-CD");
  const [freeBags, setFreeBags] = useState("2");
  const [bagWeight, setBagWeight] = useState(
    String(Math.min(23, maxBagWeight)),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clearFieldError = (field: string) => {
    setErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  useEffect(() => {
    if (open && unusedCabinTypes[0]) {
      void Promise.resolve().then(() => {
        setName(unusedCabinTypes[0]);
        setErrors({});
      });
    }
  }, [open, unusedCabinTypes]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const priceCents = Math.round(Number(price) * 100);
    const r1 = Number(firstRow);
    const r2 = Number(lastRow);
    const bags = Number(freeBags);
    const weight = Number(bagWeight);
    const normalizedLayout = layout.trim().toUpperCase();

    if (!Number.isFinite(priceCents) || priceCents <= 0) {
      errs.price = "Seat price must be greater than $0.";
    }
    if (!Number.isInteger(r1) || r1 < 1) {
      errs.firstRow = "First row must be >= 1.";
    }
    if (!Number.isInteger(r2) || r2 < r1) {
      errs.lastRow = "Last row must be >= first row.";
    }
    if (!/^[A-Z]+(?:-[A-Z]+)*$/.test(normalizedLayout)) {
      errs.layout = 'Use uppercase groups separated by "-", e.g. "AB-CD".';
    }
    if (!Number.isInteger(bags) || bags < 0) {
      errs.freeBags = "Free bags must be >= 0.";
    }
    if (!Number.isInteger(weight) || weight < 0 || weight > maxBagWeight) {
      errs.bagWeight = `Bag weight must be 0–${maxBagWeight} kg.`;
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      focusFirstInvalidField(formRef.current);
      return;
    }

    setErrors({});
    setSubmitError(null);
    setSubmitting(true);
    try {
      await addFlightCabin(flightId, {
        name,
        seatPrice: priceCents,
        firstRow: r1,
        lastRow: r2,
        layout: normalizedLayout,
        freeBagCount: bags,
        freeBagWeight: weight,
      });
      toast(`${name} cabin added`);
      onOpenChange(false);
      onSaved();
    } catch (err) {
      let message = "Could not add cabin.";
      if (err instanceof ApiError) {
        message = err.message;
      }
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  };

  let submitStatus: "pending" | "idle" = "idle";
  if (submitting) {
    submitStatus = "pending";
  }

  const computedSeatSummary = formatComputedSeats(firstRow, lastRow, layout);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      label="Add Cabin"
      title="Add Cabin to Flight"
      lightDismiss={!submitting}
      dismissDisabled={submitting}
    >
      <form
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
          <DropdownSelect
            label="Cabin class"
            value={name}
            options={unusedCabinTypes.map((t) => ({ value: t, label: t }))}
            onChange={(val) => setName(val as CabinType)}
          />
          <Input
            type="number"
            step="0.01"
            min={1}
            label="Price per seat (USD)"
            value={price}
            onChange={(e) => {
              setPrice(e.target.value);
              clearFieldError("price");
            }}
            error={errors.price}
            disableNativeValidation
          />
        </div>
        <div className="role-form-grid-3">
          <Input
            type="number"
            min={1}
            label="First row"
            value={firstRow}
            onChange={(e) => {
              setFirstRow(e.target.value);
              clearFieldError("firstRow");
              clearFieldError("lastRow");
            }}
            error={errors.firstRow}
            disableNativeValidation
          />
          <Input
            type="number"
            min={1}
            label="Last row"
            value={lastRow}
            onChange={(e) => {
              setLastRow(e.target.value);
              clearFieldError("lastRow");
            }}
            error={errors.lastRow}
            disableNativeValidation
          />
          <Input
            label="Seat layout"
            value={layout}
            onChange={(e) => {
              setLayout(e.target.value.toUpperCase());
              clearFieldError("layout");
            }}
            error={errors.layout}
            disableNativeValidation
          />
        </div>
        {computedSeatSummary && (
          <p className="role-cabin-summary">
            Seat capacity: {computedSeatSummary}
          </p>
        )}
        <div className="role-form-grid-2">
          <Input
            type="number"
            min={0}
            label="Free bags"
            value={freeBags}
            onChange={(e) => {
              setFreeBags(e.target.value);
              clearFieldError("freeBags");
            }}
            error={errors.freeBags}
            disableNativeValidation
          />
          <Input
            type="number"
            min={0}
            max={maxBagWeight}
            label="Max weight per bag (kg)"
            value={bagWeight}
            onChange={(e) => {
              setBagWeight(e.target.value);
              clearFieldError("bagWeight");
            }}
            error={errors.bagWeight}
            disableNativeValidation
          />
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
            pendingLabel="Adding…"
          >
            Add cabin
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export interface EditCabinDialogProps {
  cabin: ModeratorCabinSummary | null;
  flightId: string;
  onClose: () => void;
  onSaved: () => void;
}

export function EditCabinDialog({
  cabin,
  flightId,
  onClose,
  onSaved,
}: EditCabinDialogProps) {
  const { toast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [price, setPrice] = useState("");
  const [firstRow, setFirstRow] = useState("");
  const [lastRow, setLastRow] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clearFieldError = (field: string) => {
    setErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  useEffect(() => {
    if (!cabin) {
      return;
    }
    void Promise.resolve().then(() => {
      setPrice((cabin.seatPrice / 100).toFixed(2));
      if (cabin.firstRow !== null) {
        setFirstRow(String(cabin.firstRow));
      } else {
        setFirstRow("");
      }
      if (cabin.lastRow !== null) {
        setLastRow(String(cabin.lastRow));
      } else {
        setLastRow("");
      }
      setErrors({});
      setSubmitError(null);
    });
  }, [cabin]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!cabin) {
      return;
    }

    const errs: Record<string, string> = {};
    const priceCents = Math.round(Number(price) * 100);
    const r1 = Number(firstRow);
    const r2 = Number(lastRow);

    if (!Number.isFinite(priceCents) || priceCents <= 0) {
      errs.price = "Seat price must be greater than $0.";
    }
    if (firstRow.trim() || lastRow.trim()) {
      if (!Number.isInteger(r1) || r1 < 1) {
        errs.firstRow = "First row must be >= 1.";
      }
      if (!Number.isInteger(r2) || r2 < r1) {
        errs.lastRow = "Last row must be >= first row.";
      }
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      focusFirstInvalidField(formRef.current);
      return;
    }

    setErrors({});
    setSubmitError(null);
    setSubmitting(true);
    try {
      if (firstRow.trim() && lastRow.trim()) {
        await updateFlightCabin(flightId, cabin.name, {
          seatPrice: priceCents,
          firstRow: r1,
          lastRow: r2,
        });
      } else {
        await updateFlightCabin(flightId, cabin.name, {
          seatPrice: priceCents,
        });
      }
      toast(`${cabin.name} cabin updated`);
      onClose();
      onSaved();
    } catch (err) {
      let message = "Could not update cabin.";
      if (err instanceof ApiError) {
        message = err.message;
      }
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  };

  let submitStatus: "pending" | "idle" = "idle";
  if (submitting) {
    submitStatus = "pending";
  }

  let occupiedSeats = 0;
  let cabinLayoutLabel = "—";
  let computedEditSummary: string | null = null;
  if (cabin) {
    occupiedSeats = Math.max(0, cabin.seatCount - cabin.availableSeats);
    if (cabin.layout) {
      cabinLayoutLabel = cabin.layout;
      computedEditSummary = formatComputedSeats(
        firstRow,
        lastRow,
        cabin.layout,
      );
    }
  }

  return (
    <Dialog
      open={Boolean(cabin)}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      label="Edit Cabin"
      title={`Edit ${cabin?.name ?? ""} Cabin`}
      lightDismiss={!submitting}
      dismissDisabled={submitting}
    >
      <form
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
        <p className="m-0 text-xs text-text-secondary">
          Price changes apply only to future bookings. Rows with held or booked
          seats cannot be removed.
        </p>
        {cabin && (
          <div className="role-tier-preview">
            <strong>Layout:</strong> {cabinLayoutLabel} ·{" "}
            <strong>Booked / held floor:</strong> {occupiedSeats} of{" "}
            {cabin.seatCount} seats (minimum {occupiedSeats} seats required)
          </div>
        )}
        <Input
          type="number"
          step="0.01"
          min={1}
          label="Price per seat (USD)"
          value={price}
          onChange={(e) => {
            setPrice(e.target.value);
            clearFieldError("price");
          }}
          error={errors.price}
          disableNativeValidation
        />
        <div className="role-form-grid-2">
          <Input
            type="number"
            min={1}
            label="First row"
            value={firstRow}
            onChange={(e) => {
              setFirstRow(e.target.value);
              clearFieldError("firstRow");
              clearFieldError("lastRow");
            }}
            error={errors.firstRow}
            disableNativeValidation
          />
          <Input
            type="number"
            min={1}
            label="Last row"
            value={lastRow}
            onChange={(e) => {
              setLastRow(e.target.value);
              clearFieldError("lastRow");
            }}
            error={errors.lastRow}
            disableNativeValidation
          />
        </div>
        {computedEditSummary && (
          <p className="role-cabin-summary">
            Projected capacity: {computedEditSummary}
          </p>
        )}
        <div className="role-actions-row pt-2">
          <Button
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            status={submitStatus}
            pendingLabel="Saving…"
          >
            Save cabin
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
