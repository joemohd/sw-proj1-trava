"use client";

import { useEffect, useState } from "react";
import { Button, Dialog } from "@/components/ui";
import {
  ApiError,
  cancelHotelBooking,
  type CancelHotelBookingResponse,
  getHotelCancellationQuote,
} from "@/lib/api";
import { formatCents, formatShortDateUtc } from "@/lib/format";

export interface CancelReservationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
  hotelName: string;
  checkIn: string;
  total: number;
  onCancelled: (result: CancelHotelBookingResponse) => void;
}

type CancelQuoteState = { amount: number; percent: number } | { error: string } | null;

export function CancelReservationDialog({
  open,
  onOpenChange,
  bookingId,
  hotelName,
  checkIn,
  total,
  onCancelled,
}: CancelReservationDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [attempt, setAttempt] = useState(0);
  const [quote, setQuote] = useState<CancelQuoteState>(null);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    getHotelCancellationQuote(bookingId, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setQuote(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setQuote({ error: "We couldn’t check the refund. Try again, or contact support with your reservation reference if the problem continues." });
        }
      });
    return () => controller.abort();
  }, [bookingId, open, attempt]);

  const preview = quote && "amount" in quote ? quote : null;

  const handleOpenChange = (next: boolean) => {
    if (submitting) return;
    if (!next) {
      setError(null);
      setQuote(null);
    }
    onOpenChange(next);
  };

  const confirm = async () => {
    if (!preview || submitting) return;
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

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      label="Cancel reservation"
      title={`Cancel your stay at ${hotelName}?`}
      dismissDisabled={submitting}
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

        {quote && "error" in quote ? (
          <div>
            <p className="hotel-banner hotel-banner-error" role="alert">{quote.error}</p>
            <Button variant="secondary" size="sm" onClick={() => {
              setQuote(null);
              setAttempt((current) => current + 1);
            }}>
              Retry refund preview
            </Button>
          </div>
        ) : preview ? (
          <dl className="hotel-cancel-preview">
            <div>
              <dt>Check-in</dt>
              <dd>
                {formatShortDateUtc(checkIn)}
              </dd>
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
