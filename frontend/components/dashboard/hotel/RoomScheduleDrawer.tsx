"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import {
  Button,
  DatePicker,
  Dialog,
  FieldError,
  useToast,
} from "@/components/ui";
import { DropdownSelect } from "../shared";
import {
  addRoomAvailability,
  ApiError,
  updateRoomBlockedDates,
  type HotelRoomItem,
} from "@/lib/api";

export interface RoomScheduleDrawerProps {
  room: HotelRoomItem | null;
  hotelId: string;
  onClose: () => void;
  onUpdated: (updated: HotelRoomItem) => void;
}

export function RoomScheduleDrawer({
  room,
  hotelId,
  onClose,
  onUpdated,
}: RoomScheduleDrawerProps) {
  const { toast } = useToast();
  const [availStart, setAvailStart] = useState("");
  const [availEnd, setAvailEnd] = useState("");
  const [availError, setAvailError] = useState<string | undefined>(undefined);
  const [availSubmitting, setAvailSubmitting] = useState(false);

  const [blockStart, setBlockStart] = useState("");
  const [blockEnd, setBlockEnd] = useState("");
  const [blockAction, setBlockAction] = useState<"block" | "unblock">("block");
  const [blockError, setBlockError] = useState<string | undefined>(undefined);
  const [blockSubmitting, setBlockSubmitting] = useState(false);

  const handleClose = () => {
    setAvailError(undefined);
    setBlockError(undefined);
    onClose();
  };

  const handleAddAvailability = async (e: FormEvent) => {
    e.preventDefault();
    if (!room) {
      return;
    }
    if (!availStart || !availEnd || availEnd <= availStart) {
      setAvailError("End date must be after start date.");
      return;
    }
    setAvailError(undefined);
    setAvailSubmitting(true);
    try {
      const updated = await addRoomAvailability(hotelId, room.id, {
        startDate: availStart,
        endDate: availEnd,
      });
      setAvailStart("");
      setAvailEnd("");
      toast("Bookable window added.");
      onUpdated(updated);
    } catch (err) {
      let errorMessage = "Could not add availability.";
      if (err instanceof ApiError) {
        errorMessage = err.message;
      }
      setAvailError(errorMessage);
    } finally {
      setAvailSubmitting(false);
    }
  };

  const handleBlockDates = async (e: FormEvent) => {
    e.preventDefault();
    if (!room) {
      return;
    }
    if (!blockStart || !blockEnd || blockEnd <= blockStart) {
      setBlockError("End date must be after start date.");
      return;
    }
    setBlockError(undefined);
    setBlockSubmitting(true);
    try {
      const updated = await updateRoomBlockedDates(hotelId, room.id, {
        startDate: blockStart,
        endDate: blockEnd,
        action: blockAction,
      });
      setBlockStart("");
      setBlockEnd("");
      let toastMessage = "Dates unblocked for this room.";
      if (blockAction === "block") {
        toastMessage = "Dates blocked for this room.";
      }
      toast(toastMessage);
      onUpdated(updated);
    } catch (err) {
      let errorMessage = "Could not update blocked dates.";
      if (err instanceof ApiError) {
        errorMessage = err.message;
      }
      setBlockError(errorMessage);
    } finally {
      setBlockSubmitting(false);
    }
  };

  let availButtonStatus: "pending" | "idle" = "idle";
  if (availSubmitting) {
    availButtonStatus = "pending";
  }

  let blockButtonStatus: "pending" | "idle" = "idle";
  if (blockSubmitting) {
    blockButtonStatus = "pending";
  }

  let blockButtonLabel = "Unblock dates";
  if (blockAction === "block") {
    blockButtonLabel = "Block dates";
  }

  let drawerBody: ReactNode = null;
  if (room) {
    let availabilityContent: ReactNode;
    if (room.availability.length === 0) {
      availabilityContent = (
        <p className="m-0 text-xs text-text-secondary">
          No bookable date ranges defined yet.
        </p>
      );
    } else {
      availabilityContent = (
        <ul className="role-mini-list">
          {room.availability.map((range, i) => (
            <li key={i} className="role-mini-item tabular-val">
              <span>
                {range.startDate} → {range.endDate}
              </span>
            </li>
          ))}
        </ul>
      );
    }

    let blockedDatesContent: ReactNode;
    if (room.blockedDates.length === 0) {
      blockedDatesContent = (
        <p className="m-0 text-xs text-text-secondary">
          No blocked dates.
        </p>
      );
    } else {
      blockedDatesContent = (
        <ul className="role-mini-list">
          {room.blockedDates.map((range, i) => (
            <li key={i} className="role-mini-item tabular-val">
              <span>
                {range.startDate} → {range.endDate}
              </span>
            </li>
          ))}
        </ul>
      );
    }

    drawerBody = (
      <div className="role-stack">
        <section className="role-panel-recessed role-form-stack">
          <strong className="text-sm font-medium text-text-primary">
            Bookable Windows ({room.availability.length})
          </strong>
          {availabilityContent}
          <form
            className="role-form-stack pt-2"
            noValidate
            onSubmit={(e) => void handleAddAvailability(e)}
          >
            <div className="role-form-grid-2">
              <DatePicker
                label="Start date"
                value={availStart}
                rangeStart={availStart}
                rangeEnd={availEnd}
                placeholder="Start date"
                onChange={setAvailStart}
              />
              <DatePicker
                label="End date"
                value={availEnd}
                min={availStart || undefined}
                rangeStart={availStart}
                rangeEnd={availEnd}
                placeholder="End date"
                onChange={setAvailEnd}
              />
            </div>
            <FieldError message={availError} />
            <div>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                status={availButtonStatus}
                pendingLabel="Adding…"
              >
                Add bookable window
              </Button>
            </div>
          </form>
        </section>

        <section className="role-panel-recessed role-form-stack">
          <strong className="text-sm font-medium text-text-primary">
            Blocked Dates ({room.blockedDates.length})
          </strong>
          {blockedDatesContent}
          <form
            className="role-form-stack pt-2"
            noValidate
            onSubmit={(e) => void handleBlockDates(e)}
          >
            <DropdownSelect
              label="Action"
              value={blockAction}
              options={[
                { value: "block", label: "Block date range" },
                { value: "unblock", label: "Unblock date range" },
              ]}
              onChange={(val) => setBlockAction(val as "block" | "unblock")}
            />
            <div className="role-form-grid-2">
              <DatePicker
                label="Start date"
                value={blockStart}
                rangeStart={blockStart}
                rangeEnd={blockEnd}
                placeholder="Start date"
                onChange={setBlockStart}
              />
              <DatePicker
                label="End date"
                value={blockEnd}
                min={blockStart || undefined}
                rangeStart={blockStart}
                rangeEnd={blockEnd}
                placeholder="End date"
                onChange={setBlockEnd}
              />
            </div>
            <FieldError message={blockError} />
            <div>
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                status={blockButtonStatus}
                pendingLabel="Updating…"
              >
                {blockButtonLabel}
              </Button>
            </div>
          </form>
        </section>
      </div>
    );
  }

  return (
    <Dialog
      open={Boolean(room)}
      onOpenChange={(open) => {
        if (!open) {
          handleClose();
        }
      }}
      variant="drawer"
      label="Room Schedule"
      title={`Room #${room?.number ?? ""} Dates`}
    >
      {drawerBody}
    </Dialog>
  );
}
