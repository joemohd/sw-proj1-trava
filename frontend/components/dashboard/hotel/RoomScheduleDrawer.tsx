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
  updateHotelRoom,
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

  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  const [blockStart, setBlockStart] = useState("");
  const [blockEnd, setBlockEnd] = useState("");
  const [blockAction, setBlockAction] = useState<"block" | "unblock">("block");
  const [blockError, setBlockError] = useState<string | undefined>(undefined);
  const [blockSubmitting, setBlockSubmitting] = useState(false);

  const handleClose = () => {
    setAvailError(undefined);
    setBlockError(undefined);
    setEditingIndex(null);
    onClose();
  };

  const handleStartEditAvailability = (index: number) => {
    if (!room) {
      return;
    }
    const target = room.availability[index];
    if (!target) {
      return;
    }
    setAvailError(undefined);
    setEditingIndex(index);
    setEditStart(target.startDate);
    setEditEnd(target.endDate);
  };

  const handleSaveEditAvailability = async (index: number) => {
    if (!room) {
      return;
    }
    if (!editStart || !editEnd || editEnd <= editStart) {
      setAvailError("End date must be after start date.");
      return;
    }
    const nextAvailability = room.availability.map((range, i) => {
      if (i === index) {
        return { startDate: editStart, endDate: editEnd };
      }
      return { startDate: range.startDate, endDate: range.endDate };
    });
    setAvailError(undefined);
    setEditSaving(true);
    try {
      const updated = await updateHotelRoom(hotelId, room.id, {
        availability: nextAvailability,
      });
      setEditingIndex(null);
      toast("Bookable window updated.");
      onUpdated(updated);
    } catch (err) {
      let errorMessage = "Could not update availability.";
      if (err instanceof ApiError) {
        errorMessage = err.message;
      }
      setAvailError(errorMessage);
    } finally {
      setEditSaving(false);
    }
  };

  const handleRemoveAvailability = async (index: number) => {
    if (!room) {
      return;
    }
    const nextAvailability = room.availability
      .filter((_, i) => i !== index)
      .map((range) => ({ startDate: range.startDate, endDate: range.endDate }));
    setAvailError(undefined);
    setEditSaving(true);
    try {
      const updated = await updateHotelRoom(hotelId, room.id, {
        availability: nextAvailability,
      });
      if (editingIndex === index) {
        setEditingIndex(null);
      }
      toast("Bookable window removed.");
      onUpdated(updated);
    } catch (err) {
      let errorMessage = "Could not remove availability.";
      if (err instanceof ApiError) {
        errorMessage = err.message;
      }
      setAvailError(errorMessage);
    } finally {
      setEditSaving(false);
    }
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
          {room.availability.map((range, i) => {
            if (editingIndex === i) {
              return (
                <li key={i} className="role-mini-item flex-col items-stretch gap-2">
                  <div className="role-form-grid-2">
                    <DatePicker
                      label="Edit start date"
                      value={editStart}
                      rangeStart={editStart}
                      rangeEnd={editEnd}
                      placeholder="Start date"
                      onChange={setEditStart}
                    />
                    <DatePicker
                      label="Edit end date"
                      value={editEnd}
                      min={editStart || undefined}
                      rangeStart={editStart}
                      rangeEnd={editEnd}
                      placeholder="End date"
                      onChange={setEditEnd}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={editSaving}
                      onClick={() => void handleSaveEditAvailability(i)}
                    >
                      Save
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={editSaving}
                      onClick={() => {
                        setEditingIndex(null);
                        setAvailError(undefined);
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </li>
              );
            }
            return (
              <li key={i} className="role-mini-item tabular-val">
                <span>
                  {range.startDate} → {range.endDate}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={editSaving}
                    onClick={() => handleStartEditAvailability(i)}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={editSaving}
                    onClick={() => void handleRemoveAvailability(i)}
                  >
                    Remove
                  </Button>
                </div>
              </li>
            );
          })}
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
