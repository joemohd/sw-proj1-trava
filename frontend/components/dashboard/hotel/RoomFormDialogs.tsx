"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button, Dialog, Input, SegmentedControl, useToast } from "@/components/ui";
import { focusFirstInvalidField } from "../shared";
import {
  ApiError,
  createHotelRoom,
  updateHotelRoom,
  type HotelRoomItem,
  type RoomStatus,
} from "@/lib/api";

export interface AddRoomDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hotelId: string;
  onCreated: () => void;
}

export function AddRoomDialog({
  open,
  onOpenChange,
  hotelId,
  onCreated,
}: AddRoomDialogProps) {
  const { toast } = useToast();
  const [roomNum, setRoomNum] = useState("");
  const [roomType, setRoomType] = useState("");
  const [bedCount, setBedCount] = useState("1");
  const [maxOcc, setMaxOcc] = useState("2");
  const [priceDollars, setPriceDollars] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const resetForm = () => {
    setRoomNum("");
    setRoomType("");
    setBedCount("1");
    setMaxOcc("2");
    setPriceDollars("");
    setErrors({});
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetForm();
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const num = Number(roomNum);
    const beds = Number(bedCount);
    const occ = Number(maxOcc);
    const priceCents = Math.round(Number(priceDollars) * 100);

    if (!Number.isInteger(num) || num < 1) {
      errs.number = "Room number must be a positive integer.";
    }
    if (!roomType.trim()) {
      errs.type = "Room type is required (e.g. Deluxe Double).";
    }
    if (!Number.isInteger(beds) || beds < 1) {
      errs.bedCount = "Bed count must be >= 1.";
    }
    if (!Number.isInteger(occ) || occ < 1) {
      errs.maxOccupancy = "Max occupancy must be >= 1.";
    }
    if (!Number.isFinite(priceCents) || priceCents <= 0) {
      errs.pricePerNight = "Price per night must be greater than $0.";
    }
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      focusFirstInvalidField(e.currentTarget);
      return;
    }

    setErrors({});
    setSubmitError(null);
    setSubmitting(true);
    try {
      await createHotelRoom(hotelId, {
        number: num,
        type: roomType.trim(),
        bedCount: beds,
        maxOccupancy: occ,
        pricePerNight: priceCents,
      });
      toast(`Room ${num} added`);
      handleOpenChange(false);
      onCreated();
    } catch (err) {
      let message = "Could not create room.";
      if (err instanceof ApiError) {
        message = err.message;
      }
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  };

  let submitButtonStatus: "pending" | "idle" = "idle";
  if (submitting) {
    submitButtonStatus = "pending";
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      label="New Room"
      title="Add Room"
      lightDismiss={!submitting}
      dismissDisabled={submitting}
    >
      <form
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
            type="number"
            min={1}
            label="Room number"
            placeholder="e.g. 205"
            value={roomNum}
            onChange={(e) => {
              setRoomNum(e.target.value);
              setErrors((previous) => ({ ...previous, number: "" }));
            }}
            error={errors.number}
            disableNativeValidation
          />
          <Input
            label="Room type"
            placeholder="e.g. Deluxe Double"
            value={roomType}
            onChange={(e) => {
              setRoomType(e.target.value);
              setErrors((previous) => ({ ...previous, type: "" }));
            }}
            error={errors.type}
            disableNativeValidation
          />
        </div>
        <div className="role-form-grid-3">
          <Input
            type="number"
            min={1}
            label="Beds"
            value={bedCount}
            onChange={(e) => {
              setBedCount(e.target.value);
              setErrors((previous) => ({ ...previous, bedCount: "" }));
            }}
            error={errors.bedCount}
            disableNativeValidation
          />
          <Input
            type="number"
            min={1}
            label="Max occupancy"
            value={maxOcc}
            onChange={(e) => {
              setMaxOcc(e.target.value);
              setErrors((previous) => ({ ...previous, maxOccupancy: "" }));
            }}
            error={errors.maxOccupancy}
            disableNativeValidation
          />
          <Input
            type="number"
            step="0.01"
            min={1}
            label="Price / night (USD)"
            placeholder="145.00"
            value={priceDollars}
            onChange={(e) => {
              setPriceDollars(e.target.value);
              setErrors((previous) => ({ ...previous, pricePerNight: "" }));
            }}
            error={errors.pricePerNight}
            disableNativeValidation
          />
        </div>
        <div className="role-actions-row pt-2">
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
            variant="primary"
            status={submitButtonStatus}
            pendingLabel="Adding…"
          >
            Add room
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export interface EditRoomDialogProps {
  room: HotelRoomItem | null;
  hotelId: string;
  onClose: () => void;
  onSaved: () => void;
}

export function EditRoomDialog({
  room,
  hotelId,
  onClose,
  onSaved,
}: EditRoomDialogProps) {
  const { toast } = useToast();
  const [beds, setBeds] = useState("");
  const [occ, setOcc] = useState("");
  const [priceDollars, setPriceDollars] = useState("");
  const [status, setStatus] = useState<RoomStatus>("active");
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!room) {
      return;
    }
    void Promise.resolve().then(() => {
      setBeds(String(room.bedCount));
      setOcc(String(room.maxOccupancy));
      setPriceDollars((room.pricePerNight / 100).toFixed(2));
      setStatus(room.status);
      setConfirmDeactivate(false);
      setErrors({});
      setSubmitError(null);
    });
  }, [room]);

  const isDeactivating = room?.status === "active" && status === "deactivated";

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!room) {
      return;
    }

    const errs: Record<string, string> = {};
    const parsedBeds = Number(beds);
    const parsedOcc = Number(occ);
    const priceCents = Math.round(Number(priceDollars) * 100);

    if (!Number.isInteger(parsedBeds) || parsedBeds < 1) {
      errs.bedCount = "Bed count must be >= 1.";
    }
    if (!Number.isInteger(parsedOcc) || parsedOcc < 1) {
      errs.maxOccupancy = "Max occupancy must be >= 1.";
    }
    if (!Number.isFinite(priceCents) || priceCents <= 0) {
      errs.pricePerNight = "Price per night must be greater than $0.";
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      focusFirstInvalidField(e.currentTarget);
      return;
    }

    if (isDeactivating && !confirmDeactivate) {
      setErrors({});
      setSubmitError(null);
      setConfirmDeactivate(true);
      return;
    }

    setErrors({});
    setSubmitError(null);
    setSubmitting(true);
    try {
      await updateHotelRoom(hotelId, room.id, {
        bedCount: parsedBeds,
        maxOccupancy: parsedOcc,
        pricePerNight: priceCents,
        status,
      });
      toast(`Room ${room.number} updated`);
      setConfirmDeactivate(false);
      onClose();
      onSaved();
    } catch (err) {
      let message = "Could not update room.";
      if (err instanceof ApiError) {
        message = err.message;
      }
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  };

  let submitButtonStatus: "pending" | "idle" = "idle";
  if (submitting) {
    submitButtonStatus = "pending";
  }

  let submitButtonVariant: "primary" | "destructive" = "primary";
  let submitButtonLabel = "Save changes";
  if (confirmDeactivate && isDeactivating) {
    submitButtonVariant = "destructive";
    submitButtonLabel = "Confirm & deactivate room";
  }

  return (
    <Dialog
      open={Boolean(room)}
      onOpenChange={(open) => {
        if (!open) {
          setConfirmDeactivate(false);
          onClose();
        }
      }}
      label="Edit Room"
      title={`Edit Room #${room?.number ?? ""}`}
      lightDismiss={!submitting}
      dismissDisabled={submitting}
    >
      <form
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
          Nightly rate changes apply only to future bookings and do not affect
          existing reservations.
        </p>
        <div className="role-form-grid-2">
          <Input
            type="number"
            min={1}
            label="Beds"
            value={beds}
            onChange={(e) => {
              setBeds(e.target.value);
              setErrors((previous) => ({ ...previous, bedCount: "" }));
            }}
            error={errors.bedCount}
            disableNativeValidation
          />
          <Input
            type="number"
            min={1}
            label="Max occupancy"
            value={occ}
            onChange={(e) => {
              setOcc(e.target.value);
              setErrors((previous) => ({ ...previous, maxOccupancy: "" }));
            }}
            error={errors.maxOccupancy}
            disableNativeValidation
          />
        </div>
        <div className="role-form-grid-2">
          <Input
            type="number"
            step="0.01"
            min={1}
            label="Price / night (USD)"
            value={priceDollars}
            onChange={(e) => {
              setPriceDollars(e.target.value);
              setErrors((previous) => ({ ...previous, pricePerNight: "" }));
            }}
            error={errors.pricePerNight}
            disableNativeValidation
          />
          <SegmentedControl<RoomStatus>
            label="Status"
            value={status}
            options={[
              { value: "active", label: "Active" },
              { value: "deactivated", label: "Deactivated" },
            ]}
            onChange={(val) => {
              setStatus(val);
              if (val === "active") {
                setConfirmDeactivate(false);
              }
            }}
          />
        </div>
        {isDeactivating && (
          <div className="role-inline-confirm" role="alert">
            <strong>Deactivating Room #{room?.number}</strong>
            <span>
              Deactivating hides this room from guest search and blocks new
              bookings. Saving will fail if any overlapping Confirmed or Pending
              Payment reservations exist.
            </span>
            {confirmDeactivate && (
              <span className="font-medium">
                Click &ldquo;Confirm &amp; deactivate room&rdquo; below to apply
                this change.
              </span>
            )}
          </div>
        )}
        <div className="role-actions-row pt-2">
          <Button
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={() => {
              if (confirmDeactivate) {
                setConfirmDeactivate(false);
              } else {
                onClose();
              }
            }}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant={submitButtonVariant}
            status={submitButtonStatus}
            pendingLabel="Saving…"
          >
            {submitButtonLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
