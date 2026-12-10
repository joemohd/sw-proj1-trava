"use client";

import { useState } from "react";
import { Button, Dialog } from "@/components/ui";
import {
  ApiError,
  cancelHotelBooking,
  type CancelHotelBookingResponse,
  type HotelDetailsCancellationTier,
} from "@/lib/api";
import { formatCents, formatShortDateUtc } from "@/lib/format";
import { describeCancellationTiers } from "@/lib/hotels/booking";
import { plural } from "@/lib/hotels/reservations";
import { previewRefund } from "@/lib/hotels/stay";

export interface CancelReservationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
  hotelName: string;
  checkIn: string;
  /** Integer cents */
  total: number;
  /** The hotel's tiers; null while they load or if they couldn't be loaded. */
  tiers: HotelDetailsCancellationTier[] | null;
  onCancelled: (result: CancelHotelBookingResponse) => void;
}

/**
 * Confirm cancelling the whole reservation (HTL-21, GEN-03). Shows the tier
 * that applies, the refund percentage and the refund amount before the user
 * confirms (PAY-03). The backend computes the actual refund.
 */
export function CancelReservationDialog({
  open,
  onOpenChange,
  bookingId,
  hotelName,
  checkIn,
  total,
  tiers,
  onCancelled,
}: CancelReservationDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const preview = tiers ? previewRefund(tiers, checkIn, total) : null;
  const tierLine = tiers
    ? describeCancellationTiers(tiers).find((line) => line.startDay === (preview?.tierStartDay ?? null))
    : null;

  const handleOpenChange = (next: boolean) => {
    if (submitting) return;
    if (!next) setError(null);
    onOpenChange(next);
  };

  const confirm = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const result = await cancelHotelBooking(bookingId);
      setSubmitting(false);
      onCancelled(result);
      onOpenChange(false);
    } catch (err) {
      setSubmitting(false);
      setError(
        err instanceof ApiError && err.status < 500
          ? (err.messages.join(" ") || "This reservation can't be cancelled.")
          : "We couldn't cancel the reservation. Please try again.",
      );
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      label="Cancel reservation"
      title={`Cancel your stay at ${hotelName}?`}
      lightDismiss={!submitting}
      footer={
        <>
          <Button type="button" variant="secondary" size="sm" disabled={submitting} onClick={() => handleOpenChange(false)}>
            Keep reservation
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={submitting || !preview}
            status={submitting ? "pending" : "idle"}
            pendingLabel="Cancelling…"
            onClick={confirm}
          >
            Cancel reservation
          </Button>
        </>
      }
    >
      <div className="hotel-dialog-form">
        <p className="hotel-dialog-copy">
          This cancels the <strong>entire reservation</strong>, every room. Cancelling only part of it isn&apos;t
          possible.
        </p>

        {preview ? (
          <dl className="hotel-cancel-preview">
            <div>
              <dt>Check-in</dt>
              <dd>
                {formatShortDateUtc(checkIn)} · in {plural(preview.daysBefore, "day", "days")}
              </dd>
            </div>
            <div>
              <dt>Policy that applies</dt>
              <dd>{tierLine?.label ?? "No tier applies"}</dd>
            </div>
            <div>
              <dt>Refund</dt>
              <dd>{preview.percent}%</dd>
            </div>
            <div className="hotel-cancel-preview-amount">
              <dt>You get back</dt>
              <dd>
                {formatCents(preview.amount)} <span className="hotel-cancel-of">of {formatCents(total)}</span>
              </dd>
            </div>
          </dl>
        ) : (
          <p className="hotel-dialog-copy" role="status">
            Loading the hotel&apos;s cancellation policy…
          </p>
        )}

        <p className="hotel-policies-note">
          Refunds go back to your original payment method. The final amount is calculated when you confirm.
        </p>
        {error && (
          <p className="hotel-banner hotel-banner-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
