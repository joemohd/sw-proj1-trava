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

interface ScheduleDateRange {
  startDate: string;
  endDate: string;
}

function dateRangesOverlap(
  a: ScheduleDateRange,
  b: ScheduleDateRange,
): boolean {
  return a.startDate < b.endDate && a.endDate > b.startDate;
}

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
  const [confirmRemoveIndex, setConfirmRemoveIndex] = useState<number | null>(
    null,
  );
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  const [blockStart, setBlockStart] = useState("");
  const [blockEnd, setBlockEnd] = useState("");
  const [blockAction, setBlockAction] = useState<"block" | "unblock">("block");
  const [blockError, setBlockError] = useState<string | undefined>(undefined);
  const [blockSubmitting, setBlockSubmitting] = useState(false);
  const [unblockingIndex, setUnblockingIndex] = useState<number | null>(null);

  const isBusy =
    availSubmitting ||
    blockSubmitting ||
    editSaving ||
    unblockingIndex !== null;

  const handleClose = () => {
    setAvailStart("");
    setAvailEnd("");
    setEditStart("");
    setEditEnd("");
    setBlockStart("");
    setBlockEnd("");
    setBlockAction("block");
    setAvailError(undefined);
    setBlockError(undefined);
    setEditingIndex(null);
    setConfirmRemoveIndex(null);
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
    setConfirmRemoveIndex(null);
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
    const editedRange: ScheduleDateRange = {
      startDate: editStart,
      endDate: editEnd,
    };
    const overlapsExisting = room.availability.some(
      (range, i) => i !== index && dateRangesOverlap(range, editedRange),
    );
    if (overlapsExisting) {
      setAvailError("This window overlaps another bookable date range.");
      return;
    }
    const nextAvailability = room.availability.map((range, i) => {
      if (i === index) {
        return editedRange;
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
      toast("Bookable window updated");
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
      setConfirmRemoveIndex(null);
      toast("Bookable window removed");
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
    const candidateRange: ScheduleDateRange = {
      startDate: availStart,
      endDate: availEnd,
    };
    const overlapsExisting = room.availability.some((existing) =>
      dateRangesOverlap(existing, candidateRange),
    );
    if (overlapsExisting) {
      setAvailError("This window overlaps an existing bookable date range.");
      return;
    }
    setAvailError(undefined);
    setAvailSubmitting(true);
    try {
      const updated = await addRoomAvailability(
        hotelId,
        room.id,
        candidateRange,
      );
      setAvailStart("");
      setAvailEnd("");
      toast("Bookable window added");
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

  const handleQuickUnblock = async (
    range: ScheduleDateRange,
    index: number,
  ) => {
    if (!room) {
      return;
    }
    setBlockError(undefined);
    setUnblockingIndex(index);
    try {
      const updated = await updateRoomBlockedDates(hotelId, room.id, {
        startDate: range.startDate,
        endDate: range.endDate,
        action: "unblock",
      });
      toast("Dates unblocked for this room");
      onUpdated(updated);
    } catch (err) {
      let errorMessage = "Could not unblock dates.";
      if (err instanceof ApiError) {
        errorMessage = err.message;
      }
      setBlockError(errorMessage);
    } finally {
      setUnblockingIndex(null);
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

  let editSaveStatus: "pending" | "idle" = "idle";
  if (editSaving) {
    editSaveStatus = "pending";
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
                <li
                  key={`${range.startDate}-${range.endDate}-${i}`}
                  className="role-mini-item flex-col items-stretch gap-2"
                >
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
                      status={editSaveStatus}
                      pendingLabel="Saving…"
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
            if (confirmRemoveIndex === i) {
              return (
                <li
                  key={`${range.startDate}-${range.endDate}-${i}`}
                  className="role-mini-item flex-col items-stretch gap-2"
                >
                  <div className="role-inline-confirm" role="alert">
                    <span>
                      Remove bookable window{" "}
                      <strong className="tabular-val">
                        {range.startDate} → {range.endDate}
                      </strong>
                      ? Existing reservations remain unaffected, but guests will
                      no longer be able to book this window.
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        status={editSaveStatus}
                        pendingLabel="Removing…"
                        onClick={() => void handleRemoveAvailability(i)}
                      >
                        Confirm remove
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={editSaving}
                        onClick={() => setConfirmRemoveIndex(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                </li>
              );
            }
            return (
              <li
                key={`${range.startDate}-${range.endDate}-${i}`}
                className="role-mini-item tabular-val"
              >
                <span>
                  {range.startDate} → {range.endDate}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => handleStartEditAvailability(i)}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => {
                      setEditingIndex(null);
                      setConfirmRemoveIndex(i);
                    }}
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
          {room.blockedDates.map((range, i) => {
            let unblockStatus: "pending" | "idle" = "idle";
            if (unblockingIndex === i) {
              unblockStatus = "pending";
            }
            return (
              <li
                key={`${range.startDate}-${range.endDate}-${i}`}
                className="role-mini-item tabular-val"
              >
                <span>
                  {range.startDate} → {range.endDate}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isBusy && unblockingIndex !== i}
                  status={unblockStatus}
                  pendingLabel="Unblocking…"
                  onClick={() => void handleQuickUnblock(range, i)}
                >
                  Unblock
                </Button>
              </li>
            );
          })}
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
                onChange={(val) => {
                  setAvailStart(val);
                  if (availError) {
                    setAvailError(undefined);
                  }
                }}
              />
              <DatePicker
                label="End date"
                value={availEnd}
                min={availStart || undefined}
                rangeStart={availStart}
                rangeEnd={availEnd}
                placeholder="End date"
                onChange={(val) => {
                  setAvailEnd(val);
                  if (availError) {
                    setAvailError(undefined);
                  }
                }}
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
      lightDismiss={!isBusy}
      dismissDisabled={isBusy}
    >
      {drawerBody}
    </Dialog>
  );
}
