"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { HotelStayCard } from "@/components/bookings/hotels/HotelStayCard";
import { FlightTicket, hasIssuedFlightTicket } from "@/components/flight-bookings/FlightTicket";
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
  type LedgerRow,
} from "@/components/ui";
import {
  ApiError,
  RETRYABLE_INTENT_STATUSES,
  getFlightETicketUrl,
  getMyFlightBooking,
  getMyHotelBooking,
  getPayment,
  normalizeHotelStatus,
  type FlightBookingItem,
  type HotelReservationDetail,
  type Payment,
} from "@/lib/api";
import { flightSearchForBooking, hotelSearchForBooking } from "@/lib/bookings/recovery";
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

export function PaymentConfirmationView({ paymentId }: PaymentConfirmationViewProps) {
  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="Payment status">
      {() => <ConfirmationContent key={paymentId} paymentId={paymentId} />}
    </AuthenticatedShell>
  );
}

type View = "confirmed" | "verifying" | "retry" | "expired" | "cancelled";

interface ConfirmedBookingDocumentProps {
  bookingId: string;
  bookingType: Payment["bookingType"];
  onReference?: (reference: string | null) => void;
}

function ConfirmedBookingDocument({
  bookingId,
  bookingType,
  onReference,
}: ConfirmedBookingDocumentProps) {
  const [booking, setBooking] = useState<FlightBookingItem | HotelReservationDetail | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    let request: Promise<FlightBookingItem | HotelReservationDetail>;
    if (bookingType === "flight") {
      request = getMyFlightBooking(bookingId, options);
    } else {
      request = getMyHotelBooking(bookingId, options);
    }
    request.then((result) => {
      if (!controller.signal.aborted) {
        setBooking(result);
        onReference?.(result.reference ?? null);
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setUnavailable(true);
      }
    });
    return () => controller.abort();
  }, [bookingId, bookingType, onReference]);

  if (unavailable) {
    return <p className="pay-note" role="status">Booking details couldn’t load here. They’re available from your booking.</p>;
  }
  if (!booking) {
    return <p className="pay-note" role="status">Loading booking details…</p>;
  }
  if ("segments" in booking) {
    if (!hasIssuedFlightTicket(booking.status)) {
      return null;
    }
    return (
      <section className="grid min-w-0 gap-3" aria-label="Flight tickets">
        {booking.segments.map((segment, index) => (
          <FlightTicket
            key={`${segment.flightId}-${index}`}
            segment={segment}
            segmentIndex={index}
            reference={booking.reference}
          />
        ))}
      </section>
    );
  }
  const status = normalizeHotelStatus(booking.status);
  if (status !== "Confirmed" && status !== "Completed") {
    return null;
  }
  return <HotelStayCard reservation={booking} />;
}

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
  if (payment.status === "succeeded" || payment.status === "processing") {
    return "verifying";
  }
  if (holdExpired || payment.status === "canceled") {
    return "expired";
  }
  if (RETRYABLE_INTENT_STATUSES.includes(payment.status)) {
    return "retry";
  }
  return "verifying";
}

interface PaymentNotFoundError {
  kind: "not-found";
}

interface PaymentOtherError {
  kind: "other";
  message: string;
}

type PaymentFetchError = PaymentNotFoundError | PaymentOtherError;

interface FetchState {
  key: string | null;
  payment: Payment | null;
  holdRemaining: number | null;
  error: PaymentFetchError | null;
}

function ConfirmationContent({ paymentId }: PaymentConfirmationViewProps) {
  const [reloadKey, setReloadKey] = useState(0);
  const [pollCount, setPollCount] = useState(0);
  const [holdExpired, setHoldExpired] = useState(false);
  const [bookingReference, setBookingReference] = useState<string | null>(null);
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
        if (controller.signal.aborted) {
          return;
        }
        let holdRemaining: number | null = null;
        if (payment.holdExpiresAt) {
          holdRemaining = secondsUntil(payment.holdExpiresAt, Date.now());
        }
        setState({ key: requestKey, payment, holdRemaining, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        let error: FetchState["error"];
        if (err instanceof ApiError && (err.status === 404 || err.status === 400 || err.status === 403)) {
          error = { kind: "not-found" };
        } else {
          error = { kind: "other", message: errorMessage(err, "We couldn't check this payment right now.") };
        }
        setState((prev) => ({ ...prev, key: requestKey, error }));
      });
    return () => controller.abort();
  }, [paymentId, requestKey]);

  const loading = state.key !== requestKey;
  const payment = state.payment;
  let view: View | null = null;
  if (payment) {
    view = deriveView(payment, holdExpired || state.holdRemaining === 0);
  }
  const [recovery, setRecovery] = useState<{ bookingId: string; href: string }>();
  const closedBookingId = view === "expired" || view === "cancelled" ? payment?.bookingId : undefined;
  const bookingType = payment?.bookingType;

  useEffect(() => {
    if (!closedBookingId || !bookingType) return;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const result = bookingType === "flight"
      ? getMyFlightBooking(closedBookingId, options).then(flightSearchForBooking)
      : getMyHotelBooking(closedBookingId, options).then(hotelSearchForBooking);
    result.then((href) => {
      if (!controller.signal.aborted) setRecovery({ bookingId: closedBookingId, href });
    }).catch(() => { /* Generic search remains available. */ });
    return () => controller.abort();
  }, [bookingType, closedBookingId]);

  useEffect(() => {
    if (loading || view !== "verifying" || pollCount >= VERIFY_POLL_MAX_ATTEMPTS) {
      return;
    }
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
    let errorContent: ReactNode;
    if (state.error?.kind === "not-found") {
      errorContent = (
        <EmptyState
          title="Payment not found"
          description="This payment doesn't exist or isn't linked to your account."
          action={
            <ButtonLink href={ROUTES.bookings} variant="secondary">
              View my bookings
            </ButtonLink>
          }
        />
      );
    } else {
      let errorDescription: string | undefined;
      if (state.error?.kind === "other") {
        errorDescription = state.error.message;
      }
      errorContent = (
        <EmptyState
          mark="!"
          title="Couldn't check this payment"
          description={errorDescription}
          action={
            <Button variant="secondary" onClick={refresh}>
              Try again
            </Button>
          }
        />
      );
    }
    return (
      <div className="app-container pay-page pay-page-narrow">
        {header("Payment", "Payment")}
        <div className="pay-panel" role="alert">
          {errorContent}
        </div>
      </div>
    );
  }

  const typeLabel = BOOKING_TYPE_LABEL[payment.bookingType];
  const amount = formatPaymentAmount(payment.amount, payment.currency);
  const checkoutHref = ROUTES.paymentCheckout(payment.bookingType, payment.bookingId);
  const searchHref = recovery?.bookingId === payment.bookingId
    ? recovery.href
    : payment.bookingType === "flight" ? ROUTES.flights : ROUTES.hotels;
  let refreshError: string | null = null;
  if (!loading && state.error?.kind === "other") {
    refreshError = state.error.message;
  }
  let amountLabel = "Amount";
  if (view === "confirmed") {
    amountLabel = "Amount paid";
  }

  const ledgerRows: LedgerRow[] = [];
  if (bookingReference) {
    ledgerRows.push({
      label: "Booking reference",
      value: <strong className="pay-mono">{bookingReference}</strong>,
    });
  }
  ledgerRows.push(
    { label: "Booking", value: typeLabel },
    { label: "Booking ID", value: <span className="pay-mono">{payment.bookingId}</span> },
    { label: "Stripe payment ID", value: <span className="pay-mono">{payment.id}</span> },
    {
      label: amountLabel,
      value: amount,
      tone: "total",
    },
  );

  const ledger = (
    <LedgerList
      className="pay-ledger receipt-ledger"
      rows={ledgerRows}
    />
  );

  if (view === "confirmed") {
    let confirmedTitle = "Your stay is reserved";
    let confirmedActions: ReactNode;
    if (payment.bookingType === "flight") {
      confirmedTitle = "Your flight is booked";
      confirmedActions = (
        <>
          <ButtonLink
            variant="primary"
            href={getFlightETicketUrl(payment.bookingId)}
            download
            prefetch={false}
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
      );
    } else {
      confirmedActions = (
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
      );
    }
    return (
      <div className="app-container pay-page pay-page-narrow">
        {header(confirmedTitle, "Payment confirmed")}
        <ConfirmedBookingDocument
          key={`${payment.bookingType}:${payment.bookingId}`}
          bookingId={payment.bookingId}
          bookingType={payment.bookingType}
          onReference={setBookingReference}
        />
        <article className="pay-panel receipt-paper" aria-labelledby="pay-receipt-title">
          <header className="pay-refund-head">
            <div>
              <h2 className="card-label" id="pay-receipt-title">
                Receipt
              </h2>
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
          <footer className="pay-actions receipt-actions">
            {confirmedActions}
            <LinkButton href={ROUTES.dashboard}>Back to dashboard</LinkButton>
          </footer>
        </article>
      </div>
    );
  }

  if (view === "verifying") {
    const stillPolling = pollCount < VERIFY_POLL_MAX_ATTEMPTS;
    let verifySpinner: ReactNode = null;
    let verifyHeading = "Still waiting for Stripe to confirm";
    if (stillPolling || loading) {
      verifySpinner = <Spinner />;
      verifyHeading = "Verifying payment with Stripe";
    }
    let verifyCopy =
      "This is taking longer than usual. You won't be charged twice; refresh in a moment, or check your bookings later.";
    if (stillPolling) {
      verifyCopy =
        "Stripe accepted your card. We're checking the result before confirming your booking — this usually takes a few seconds.";
    }
    return (
      <div className="app-container pay-page pay-page-narrow">
        {header("Confirming your payment", "Payment received")}
        <section className="pay-panel" aria-labelledby="pay-verify-title">
          <h2 className="pay-verifying" id="pay-verify-title" role="status" aria-live="polite">
            {verifySpinner}
            {verifyHeading}
          </h2>
          <p className="pay-refund-copy">
            {verifyCopy}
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
    let retryAlertTitle = "Payment still needs your card";
    if (payment.lastError) {
      retryAlertTitle = "Your card was not charged";
    }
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
              {retryAlertTitle}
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

  const isExpired = view === "expired";
  let closedHeaderTitle = "This booking was cancelled";
  let closedAlertTitle = "There's nothing left to pay";
  let closedCopy =
    "This booking is no longer active. Any refund due appears on the booking's details.";
  if (isExpired) {
    closedHeaderTitle = "Your hold has expired";
    closedAlertTitle = "Payment didn't finish within 10 minutes";
    closedCopy =
      "Holds last 10 minutes. If any money was taken after the hold ended, it's refunded in full automatically.";
  }
  let holdUnit = "rooms";
  let searchLabel = "Search hotels";
  if (payment.bookingType === "flight") {
    holdUnit = "seats";
    searchLabel = "Search flights";
  }
  return (
    <div className="app-container pay-page pay-page-narrow">
      {header(closedHeaderTitle, "Payment")}
      {isExpired && (
        <HoldBanner
          className="pay-hold"
          remainingSeconds={0}
          state="expired"
          description={`The ${holdUnit} went back on sale.`}
        />
      )}
      <section className="pay-panel" aria-labelledby="pay-closed-title">
        <h2 className="pay-alert-title" id="pay-closed-title">
          {closedAlertTitle}
        </h2>
        <p className="pay-refund-copy">
          {closedCopy}
        </p>
        {ledger}
        <footer className="pay-actions">
          <ButtonLink href={searchHref} variant="primary">
            {searchLabel}
          </ButtonLink>
          <ButtonLink href={ROUTES.bookings} variant="secondary">
            View my bookings
          </ButtonLink>
        </footer>
      </section>
    </div>
  );
}
