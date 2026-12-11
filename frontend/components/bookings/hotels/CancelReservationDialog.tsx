"use client";

import { useState, type ReactNode } from "react";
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
  total: number;
  tiers: HotelDetailsCancellationTier[] | null;
  onCancelled: (result: CancelHotelBookingResponse) => void;
}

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

  let preview: ReturnType<typeof previewRefund> | null;
  let tierLine: ReturnType<typeof describeCancellationTiers>[number] | null | undefined;
  if (tiers) {
    preview = previewRefund(tiers, checkIn, total);
    tierLine = describeCancellationTiers(tiers).find((line) => line.startDay === (preview?.tierStartDay ?? null));
  } else {
    preview = null;
    tierLine = null;
  }

  const handleOpenChange = (next: boolean) => {
    if (submitting && !next) {
      return;
    }
    if (!next) {
      setError(null);
    }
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
      if (err instanceof ApiError && err.status < 500) {
        setError(err.messages.join(" ") || "This reservation can't be cancelled.");
      } else {
        setError("We couldn't cancel the reservation. Please try again.");
      }
    }
  };

  let submitStatus: "pending" | "idle";
  if (submitting) {
    submitStatus = "pending";
  } else {
    submitStatus = "idle";
  }

  let previewContent: ReactNode;
  if (preview) {
    previewContent = (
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
    );
  } else {
    previewContent = (
      <p className="hotel-dialog-copy" role="status">
        Loading the hotel&apos;s cancellation policy…
      </p>
    );
  }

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
            disabled={!preview}
            status={submitStatus}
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

        {previewContent}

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
