"use client";

import { useEffect, useState } from "react";
import { Button, Dialog } from "@/components/ui";
import {
  ApiError,
  cancelFlightBooking,
  getFlightCancellationQuote,
  type CancelFlightBookingResponse,
  type FlightCancellationQuote,
} from "@/lib/api";
import { formatCents } from "@/lib/format";
import { plural } from "@/lib/hotels/reservations";

export interface CancelFlightBookingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
  routeLabel: string;
  onCancelled: (result: CancelFlightBookingResponse) => void;
}

/**
 * Confirm cancelling a confirmed flight booking (FLT-26, PAY-03).
 * Loads the live airline refund quote from GET /api/flight-bookings/:id/cancellation
 * before allowing confirmation.
 */
export function CancelFlightBookingDialog({
  open,
  onOpenChange,
  bookingId,
  routeLabel,
  onCancelled,
}: CancelFlightBookingDialogProps) {
  const [quote, setQuote] = useState<FlightCancellationQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;

    getFlightCancellationQuote(bookingId)
      .then((res) => {
        if (!active) return;
        setQuote(res);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setQuoteError(
          err instanceof ApiError && err.status < 500
            ? (err.messages.join(" ") || "Could not load cancellation quote.")
            : "We couldn't load the cancellation quote. Please try again.",
        );
      });

    return () => {
      active = false;
    };
  }, [open, bookingId]);

  const quoteLoading = open && quote === null && quoteError === null;

  const handleOpenChange = (next: boolean) => {
    if (!next && !submitting) {
      setQuote(null);
      setQuoteError(null);
      setSubmitError(null);
    }
    onOpenChange(next);
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await cancelFlightBooking(bookingId);
      setSubmitting(false);
      onCancelled(result);
      onOpenChange(false);
    } catch (err) {
      setSubmitting(false);
      setSubmitError(
        err instanceof ApiError && err.status < 500
          ? (err.messages.join(" ") || "This booking can't be cancelled.")
          : "We couldn't cancel this booking. Please try again.",
      );
    }
  };

  const canConfirm = Boolean(quote?.cancellable) && !quoteLoading && !quoteError;

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      label="Cancel flight booking"
      title={`Cancel ${routeLabel}?`}
      lightDismiss={!submitting}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={submitting}
            onClick={() => handleOpenChange(false)}
          >
            Keep booking
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={!canConfirm}
            status={submitting ? "pending" : "idle"}
            pendingLabel="Cancelling…"
            onClick={() => void handleConfirm()}
          >
            Cancel booking
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <p className="booking-cancel-copy">
          Cancelling releases all seats on this booking for every passenger.
          This action cannot be undone.
        </p>

        {quoteLoading ? (
          <p className="booking-cancel-copy" role="status">
            Calculating your refund under the airline&apos;s policy…
          </p>
        ) : quoteError ? (
          <p className="bookings-error-copy" role="alert">
            {quoteError}
          </p>
        ) : quote ? (
          quote.cancellable ? (
            <dl className="booking-cancel-preview">
              <div>
                <dt>Time before departure</dt>
                <dd>
                  {plural(quote.daysBeforeDeparture, "day", "days")}
                </dd>
              </div>
              <div>
                <dt>Refund rate</dt>
                <dd>{quote.refundPercentage}%</dd>
              </div>
              <div>
                <dt>Amount paid</dt>
                <dd>{formatCents(quote.totalPaid)}</dd>
              </div>
              <div className="booking-cancel-preview-amount">
                <dt>Estimated refund</dt>
                <dd>{formatCents(quote.refundAmount)}</dd>
              </div>
            </dl>
          ) : (
            <p className="bookings-error-copy" role="alert">
              {quote.reason ?? "This booking is no longer eligible for cancellation."}
            </p>
          )
        ) : null}

        <p className="booking-card-meta">
          Refunds return to your original payment method.
        </p>

        {submitError && (
          <p className="bookings-error-copy" role="alert">
            {submitError}
          </p>
        )}
      </div>
    </Dialog>
  );
}
