"use client";

import { useCallback, useEffect, useState } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Badge,
  BellIcon,
  Breadcrumbs,
  Button,
  ButtonLink,
  DownloadIcon,
  EmptyState,
  Eyebrow,
  Heading,
  HoldBanner,
  LedgerList,
  LinkButton,
  SkeletonBlock,
  SkeletonLine,
  Spinner,
} from "@/components/ui";
import {
  ApiError,
  RETRYABLE_INTENT_STATUSES,
  getFlightETicketUrl,
  getPayment,
  type Payment,
} from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import {
  BOOKING_TYPE_LABEL,
  VERIFY_POLL_INTERVAL_MS,
  VERIFY_POLL_MAX_ATTEMPTS,
  errorMessage,
  formatPaymentAmount,
  isAbortError,
  secondsUntil,
} from "./payment-helpers";

export interface PaymentConfirmationViewProps {
  paymentId: string;
}

/**
 * PAY-01, PAY-04, FLT-23, HTL-17: the backend-verified result of a payment —
 * confirmation, verification in progress, retry while the hold lasts, or expiry.
 */
export function PaymentConfirmationView({ paymentId }: PaymentConfirmationViewProps) {
  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="Payment status">
      {() => <ConfirmationContent key={paymentId} paymentId={paymentId} />}
    </AuthenticatedShell>
  );
}

type View = "confirmed" | "verifying" | "retry" | "expired" | "cancelled";

function deriveView(payment: Payment, holdExpired: boolean): View {
  switch (payment.bookingStatus) {
    case "Confirmed":
    case "Completed":
      return "confirmed";
    case "Expired":
      return "expired";
    case "Cancelled":
      return "cancelled";
    default:
      break;
  }
  if (payment.status === "succeeded" || payment.status === "processing") return "verifying";
  if (holdExpired || payment.status === "canceled") return "expired";
  if (RETRYABLE_INTENT_STATUSES.includes(payment.status)) return "retry";
  return "verifying";
}

type FetchState = {
  key: string | null;
  payment: Payment | null;
  /** Hold seconds left, computed when the response arrived. */
  holdRemaining: number | null;
  error: { kind: "not-found" } | { kind: "other"; message: string } | null;
};

function ConfirmationContent({ paymentId }: PaymentConfirmationViewProps) {
  const [reloadKey, setReloadKey] = useState(0);
  const [pollCount, setPollCount] = useState(0);
  const [holdExpired, setHoldExpired] = useState(false);
  const requestKey = `${paymentId}:${reloadKey}`;
  const [state, setState] = useState<FetchState>({
    key: null,
    payment: null,
    holdRemaining: null,
    error: null,
  });

  useEffect(() => {
    const controller = new AbortController();
    getPayment(paymentId, { signal: controller.signal })
      .then((payment) => {
        if (controller.signal.aborted) return;
        const holdRemaining = payment.holdExpiresAt
          ? secondsUntil(payment.holdExpiresAt, Date.now())
          : null;
        setState({ key: requestKey, payment, holdRemaining, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        // ACC-11: another user's payment is a plain 404
        const error: FetchState["error"] =
          err instanceof ApiError && (err.status === 404 || err.status === 400 || err.status === 403)
            ? { kind: "not-found" }
            : { kind: "other", message: errorMessage(err, "We couldn't check this payment right now.") };
        setState((prev) => ({ ...prev, key: requestKey, error }));
      });
    return () => controller.abort();
  }, [paymentId, requestKey]);

  const loading = state.key !== requestKey;
  const payment = state.payment;
  const view = payment ? deriveView(payment, holdExpired || state.holdRemaining === 0) : null;

  // Calm automatic polling while the backend verifies with Stripe (PAY-01)
  useEffect(() => {
    if (loading || view !== "verifying" || pollCount >= VERIFY_POLL_MAX_ATTEMPTS) return;
    const timer = window.setTimeout(() => {
      setPollCount((count) => count + 1);
      setReloadKey((key) => key + 1);
    }, VERIFY_POLL_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [loading, pollCount, view]);

  const refresh = useCallback(() => {
    setPollCount(0);
    setReloadKey((key) => key + 1);
  }, []);
  const handleHoldExpire = useCallback(() => setHoldExpired(true), []);

  const header = (title: string, eyebrow: string) => (
    <header className="pay-header">
      <Breadcrumbs
        items={[
          { label: "Dashboard", href: ROUTES.dashboard },
          { label: "Bookings", href: ROUTES.bookings },
          { label: "Payment" },
        ]}
      />
      <Eyebrow>{eyebrow}</Eyebrow>
      <Heading as="h1" scale="h2" className="pay-title">
        {title}
      </Heading>
    </header>
  );

  if (!payment) {
    if (loading) {
      return (
        <div className="app-container pay-page pay-page-narrow">
          {header("Checking your payment", "Payment")}
          <div className="pay-panel" role="status" aria-busy="true" aria-label="Loading payment">
            <SkeletonLine variant="short" />
            <SkeletonLine variant="title" />
            <SkeletonBlock className="pay-skeleton-ledger" />
          </div>
        </div>
      );
    }
    return (
      <div className="app-container pay-page pay-page-narrow">
        {header("Payment", "Payment")}
        <div className="pay-panel" role="alert">
          {state.error?.kind === "not-found" ? (
            <EmptyState
              title="Payment not found"
              description="This payment doesn't exist or isn't linked to your account."
              action={
                <ButtonLink href={ROUTES.bookings} variant="secondary">
                  View my bookings
                </ButtonLink>
              }
            />
          ) : (
            <EmptyState
              mark="!"
              title="Couldn't check this payment"
              description={state.error?.kind === "other" ? state.error.message : undefined}
              action={
                <Button variant="secondary" onClick={refresh}>
                  Try again
                </Button>
              }
            />
          )}
        </div>
      </div>
    );
  }

  const typeLabel = BOOKING_TYPE_LABEL[payment.bookingType];
  const amount = formatPaymentAmount(payment.amount, payment.currency);
  const checkoutHref = ROUTES.paymentCheckout(payment.bookingType, payment.bookingId);
  const searchHref = payment.bookingType === "flight" ? ROUTES.flights : ROUTES.hotels;
  const refreshError = !loading && state.error?.kind === "other" ? state.error.message : null;

  const ledger = (
    <LedgerList
      className="pay-ledger"
      rows={[
        { label: "Booking", value: typeLabel },
        { label: "Booking ID", value: <span className="pay-mono">{payment.bookingId}</span> },
        { label: "Stripe payment ID", value: <span className="pay-mono">{payment.id}</span> },
        {
          label: view === "confirmed" ? "Amount paid" : "Amount",
          value: amount,
          tone: "total",
        },
      ]}
    />
  );

  if (view === "confirmed") {
    return (
      <div className="app-container pay-page pay-page-narrow">
        {header(
          payment.bookingType === "flight" ? "Your flight is booked" : "Your stay is reserved",
          "Payment confirmed",
        )}
        <article className="pay-panel pay-receipt" aria-labelledby="pay-receipt-title">
          <header className="pay-refund-head">
            <div>
              <h2 className="card-label" id="pay-receipt-title">
                Receipt
              </h2>
              <p className="pay-amount">{amount}</p>
            </div>
            <Badge tone="success">Confirmed</Badge>
          </header>
          <p className="pay-refund-copy" role="status">
            Stripe and Trava have both verified this payment, so your{" "}
            {typeLabel.toLowerCase()} booking is confirmed.
          </p>
          {ledger}
          <p className="pay-note">
            <BellIcon size={15} aria-hidden="true" />
            <span>We&apos;ve sent the booking details to your notifications.</span>
          </p>
          <footer className="pay-actions">
            {payment.bookingType === "flight" ? (
              <>
                <ButtonLink
                  variant="primary"
                  href={getFlightETicketUrl(payment.bookingId)}
                  download
                >
                  <DownloadIcon aria-hidden="true" />
                  Download e-ticket (PDF)
                </ButtonLink>
                <ButtonLink
                  href={ROUTES.flightBookingSeats(payment.bookingId)}
                  variant="secondary"
                >
                  Choose seats
                </ButtonLink>
                <ButtonLink
                  href={ROUTES.flightBookingDetails(payment.bookingId)}
                  variant="secondary"
                >
                  View booking
                </ButtonLink>
              </>
            ) : (
              <>
                <ButtonLink
                  href={ROUTES.hotelBooking(payment.bookingId)}
                  variant="primary"
                >
                  View reservation
                </ButtonLink>
                <ButtonLink href={ROUTES.bookings} variant="secondary">
                  View my bookings
                </ButtonLink>
              </>
            )}
            <LinkButton href={ROUTES.dashboard}>Back to dashboard</LinkButton>
          </footer>
        </article>
      </div>
    );
  }

  if (view === "verifying") {
    const stillPolling = pollCount < VERIFY_POLL_MAX_ATTEMPTS;
    return (
      <div className="app-container pay-page pay-page-narrow">
        {header("Confirming your payment", "Payment received")}
        <section className="pay-panel" aria-labelledby="pay-verify-title">
          <h2 className="pay-verifying" id="pay-verify-title" role="status" aria-live="polite">
            {stillPolling || loading ? <Spinner /> : null}
            {stillPolling || loading
              ? "Verifying payment with Stripe"
              : "Still waiting for Stripe to confirm"}
          </h2>
          <p className="pay-refund-copy">
            {stillPolling
              ? "Stripe accepted your card. We're checking the result before confirming your booking — this usually takes a few seconds."
              : "This is taking longer than usual. You won't be charged twice; refresh in a moment, or check your bookings later."}
          </p>
          {ledger}
          {refreshError && (
            <p className="meta-text" role="alert">
              {refreshError}
            </p>
          )}
          <footer className="pay-actions">
            <Button variant="secondary" onClick={refresh} disabled={loading}>
              Refresh status
            </Button>
            <LinkButton href={ROUTES.bookings}>View my bookings</LinkButton>
          </footer>
        </section>
      </div>
    );
  }

  if (view === "retry") {
    return (
      <div className="app-container pay-page pay-page-narrow">
        {header("Payment not completed", "Payment")}
        {state.holdRemaining !== null && (
          <HoldBanner
            className="pay-hold"
            live
            remainingSeconds={state.holdRemaining}
            onExpire={handleHoldExpire}
            description="Your booking is still held, so you can try again."
          />
        )}
        <section className="pay-panel" aria-labelledby="pay-retry-title">
          <div className="pay-alert is-error" role="alert">
            <p className="pay-alert-title" id="pay-retry-title">
              {payment.lastError ? "Your card was not charged" : "Payment still needs your card"}
            </p>
            <p>{payment.lastError ?? "Return to checkout to finish paying for this booking."}</p>
          </div>
          {ledger}
          <footer className="pay-actions">
            <ButtonLink href={checkoutHref} variant="primary">
              Return to payment and retry
            </ButtonLink>
            <LinkButton href={ROUTES.bookings}>View my bookings</LinkButton>
          </footer>
        </section>
      </div>
    );
  }

  // expired / cancelled
  const isExpired = view === "expired";
  return (
    <div className="app-container pay-page pay-page-narrow">
      {header(isExpired ? "Your hold has expired" : "This booking was cancelled", "Payment")}
      {isExpired && (
        <HoldBanner
          className="pay-hold"
          remainingSeconds={0}
          state="expired"
          description={`The ${payment.bookingType === "flight" ? "seats" : "rooms"} went back on sale.`}
        />
      )}
      <section className="pay-panel" aria-labelledby="pay-closed-title">
        <h2 className="pay-alert-title" id="pay-closed-title">
          {isExpired ? "Payment didn't finish within 10 minutes" : "There's nothing left to pay"}
        </h2>
        <p className="pay-refund-copy">
          {isExpired
            ? "Holds last 10 minutes. If any money was taken after the hold ended, it's refunded in full automatically."
            : "This booking is no longer active. Any refund due appears on the booking's details."}
        </p>
        {ledger}
        <footer className="pay-actions">
          <ButtonLink href={searchHref} variant="primary">
            {payment.bookingType === "flight" ? "Search flights" : "Search hotels"}
          </ButtonLink>
          <ButtonLink href={ROUTES.bookings} variant="secondary">
            View my bookings
          </ButtonLink>
        </footer>
      </section>
    </div>
  );
}
