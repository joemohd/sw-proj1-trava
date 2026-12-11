"use client";

import { useState, type FormEvent } from "react";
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

/**
 * Room Bookable Windows & Blocked Dates Drawer (HTL-04, HTL-05, HTL-06).
 */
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
    if (!room) return;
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
      setAvailError(
        err instanceof ApiError ? err.message : "Could not add availability.",
      );
    } finally {
      setAvailSubmitting(false);
    }
  };

  const handleBlockDates = async (e: FormEvent) => {
    e.preventDefault();
    if (!room) return;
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
      toast(
        blockAction === "block"
          ? "Dates blocked for this room."
          : "Dates unblocked for this room.",
      );
      onUpdated(updated);
    } catch (err) {
      setBlockError(
        err instanceof ApiError
          ? err.message
          : "Could not update blocked dates.",
      );
    } finally {
      setBlockSubmitting(false);
    }
  };

  return (
    <Dialog
      open={Boolean(room)}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
      variant="drawer"
      label="Room Schedule"
      title={`Room #${room?.number ?? ""} Dates`}
    >
      {room && (
        <div className="role-stack">
          <section className="role-panel-recessed role-form-stack">
            <strong className="text-sm font-medium text-text-primary">
              Bookable Windows ({room.availability.length})
            </strong>
            {room.availability.length === 0 ? (
              <p className="m-0 text-xs text-text-secondary">
                No bookable date ranges defined yet.
              </p>
            ) : (
              <ul className="role-mini-list">
                {room.availability.map((range, i) => (
                  <li key={i} className="role-mini-item tabular-val">
                    <span>
                      {range.startDate} → {range.endDate}
                    </span>
                  </li>
                ))}
              </ul>
            )}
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
                  status={availSubmitting ? "pending" : "idle"}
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
            {room.blockedDates.length === 0 ? (
              <p className="m-0 text-xs text-text-secondary">
                No blocked dates.
              </p>
            ) : (
              <ul className="role-mini-list">
                {room.blockedDates.map((range, i) => (
                  <li key={i} className="role-mini-item tabular-val">
                    <span>
                      {range.startDate} → {range.endDate}
                    </span>
                  </li>
                ))}
              </ul>
            )}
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
                  status={blockSubmitting ? "pending" : "idle"}
                  pendingLabel="Updating…"
                >
                  {blockAction === "block" ? "Block dates" : "Unblock dates"}
                </Button>
              </div>
            </form>
          </section>
        </div>
      )}
    </Dialog>
  );
}
