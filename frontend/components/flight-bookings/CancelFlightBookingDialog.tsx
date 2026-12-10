"use client";

import { useEffect, useState } from "react";
import { Button, Dialog } from "@/components/ui";
import {
  cancelFlightBooking,
  getFlightCancellationQuote,
  type CancelFlightBookingResponse,
  type FlightCancellationQuote,
} from "@/lib/api/flight-bookings";
import { getBookingPolicies, type RefundTier } from "@/lib/api/payments";
import { formatCents } from "@/lib/format";
import { errorCopy, plural } from "./flight-booking-helpers";

export interface CancelFlightBookingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
  routeLabel: string;
  onCancelled: (result: CancelFlightBookingResponse) => void;
}

interface QuoteState {
  quote: FlightCancellationQuote | null;
  /** The airline's tiers (FLT-09); null when policies couldn't be loaded. */
  tiers: RefundTier[] | null;
  error: string | null;
}

/** The tier the backend applies: the largest threshold the days left still meet. */
function appliedTier(tiers: RefundTier[], daysLeft: number): RefundTier | null {
  return (
    [...tiers]
      .sort((a, b) => b.daysBefore - a.daysBefore)
      .find((tier) => daysLeft >= tier.daysBefore) ?? null
  );
}

/**
 * Confirm cancelling a confirmed flight booking (FLT-26, GEN-03, PAY-03).
 * The exact refund comes from GET /api/flight-bookings/:id/cancellation before
 * the user can confirm; the airline's tiers (PAY-02) explain where it comes from.
 */
export function CancelFlightBookingDialog({
  open,
  onOpenChange,
  bookingId,
  routeLabel,
  onCancelled,
}: CancelFlightBookingDialogProps) {
  const [state, setState] = useState<QuoteState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    Promise.all([
      getFlightCancellationQuote(bookingId),
      getBookingPolicies("flight", bookingId)
        .then((policies) => policies.providers[0]?.cancellationTiers ?? null)
        .catch(() => null),
    ])
      .then(([quote, tiers]) => {
        if (active) setState({ quote, tiers, error: null });
      })
      .catch((err: unknown) => {
        if (active) {
          setState({
            quote: null,
            tiers: null,
            error: errorCopy(err, "We couldn't calculate your refund. Please try again."),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [open, bookingId]);

  const loading = open && state === null;
  const quote = state?.quote ?? null;

  const handleOpenChange = (next: boolean) => {
    if (submitting) return;
    if (!next) {
      setState(null);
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
      setState(null);
      onCancelled(result);
      onOpenChange(false);
    } catch (err) {
      setSubmitting(false);
      setSubmitError(errorCopy(err, "We couldn't cancel this booking. Please try again."));
    }
  };

  const tier =
    quote && state?.tiers ? appliedTier(state.tiers, quote.daysBeforeDeparture) : null;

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
            disabled={!quote?.cancellable}
            status={submitting ? "pending" : "idle"}
            pendingLabel="Cancelling…"
            onClick={() => void handleConfirm()}
          >
            {quote?.cancellable
              ? `Cancel and refund ${formatCents(quote.refundAmount)}`
              : "Cancel booking"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <p className="booking-cancel-copy">
          Cancelling releases the seats of every passenger on this booking, on all
          flights. It can&apos;t be undone.
        </p>

        {loading ? (
          <p className="booking-cancel-copy" role="status">
            Calculating your refund under the airline&apos;s policy…
          </p>
        ) : state?.error ? (
          <p className="bookings-error-copy" role="alert">
            {state.error}
          </p>
        ) : quote && !quote.cancellable ? (
          <p className="bookings-error-copy" role="alert">
            {quote.reason ?? "This booking can no longer be cancelled."}
          </p>
        ) : quote ? (
          <>
            <dl className="booking-cancel-preview">
              <div>
                <dt>Time before departure</dt>
                <dd>{plural(quote.daysBeforeDeparture, "day", "days")}</dd>
              </div>
              <div>
                <dt>Airline tier applied</dt>
                <dd>
                  {tier
                    ? `${tier.daysBefore}+ days before · ${tier.refundPercentage}%`
                    : `${quote.refundPercentage}% refund`}
                </dd>
              </div>
              <div>
                <dt>Amount paid</dt>
                <dd>{formatCents(quote.totalPaid)}</dd>
              </div>
              <div className="booking-cancel-preview-amount">
                <dt>Refund ({quote.refundPercentage}%)</dt>
                <dd>{formatCents(quote.refundAmount)}</dd>
              </div>
            </dl>
            {quote.refundAmount === 0 && (
              <p className="booking-card-meta">
                Under the airline&apos;s policy this fare is no longer refundable, so
                nothing will be returned.
              </p>
            )}
          </>
        ) : null}

        <p className="booking-card-meta">
          Refunds go back to the card you paid with, in USD.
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
