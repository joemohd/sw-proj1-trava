"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import { PaymentPageFallback } from "@/components/payments/PaymentPageFallback";
import {
  VERIFY_POLL_INTERVAL_MS,
  VERIFY_POLL_MAX_ATTEMPTS,
} from "@/components/payments/payment-helpers";
import {
  Badge,
  Breadcrumbs,
  Button,
  ButtonLink,
  EmptyState,
  Eyebrow,
  Heading,
  LinkButton,
  Spinner,
} from "@/components/ui";
import {
  ApiError,
  getBookingPolicies,
  getMyHotelBooking,
  getPayment,
  normalizeHotelStatus,
  type BookingPolicies,
  type HotelReservationDetail,
} from "@/lib/api";
import { formatDateTime, paymentStatusLabel } from "@/lib/hotels/reservations";
import { ROUTES } from "@/lib/routes";
import { StaySummary } from "./StaySummary";

export interface HotelConfirmationViewProps {
  bookingId: string;
  /** Server-rendered data; null when the server couldn't load it (the view loads it instead). */
  initialBooking: HotelReservationDetail | null;
  initialPolicies: BookingPolicies | null;
}

/**
 * Hotel reservation confirmation (HTL-17, PAY-01, PAY-04): the reference and
 * stay once the backend has verified the payment, or what to do if it hasn't.
 */
export function HotelConfirmationView(props: HotelConfirmationViewProps) {
  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="Reservation confirmation">
      {() => <ConfirmationContent key={props.bookingId} {...props} />}
    </AuthenticatedShell>
  );
}

function ConfirmationContent({ bookingId, initialBooking, initialPolicies }: HotelConfirmationViewProps) {
  const [booking, setBooking] = useState(initialBooking);
  const [policies, setPolicies] = useState(initialPolicies);
  const [loadError, setLoadError] = useState<"not-found" | "error" | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [attempts, setAttempts] = useState(0);

  useEffect(() => {
    if (reloadKey === 0 && initialBooking) return;
    const controller = new AbortController();
    getMyHotelBooking(bookingId, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        setBooking(result);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const missing = error instanceof ApiError && (error.status === 404 || error.status === 400);
        setLoadError(missing ? "not-found" : "error");
      });
    return () => controller.abort();
  }, [bookingId, initialBooking, reloadKey]);

  // Check-in and check-out times come with the policies; without them the dates still show.
  useEffect(() => {
    if (policies) return;
    const controller = new AbortController();
    getBookingPolicies("hotel", bookingId, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setPolicies(result);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [bookingId, policies]);

  const status = booking ? normalizeHotelStatus(booking.status) : null;
  const payment = booking?.payment ?? null;
  const verifying =
    status === "Pending Payment" && (payment?.status === "succeeded" || payment?.status === "processing");
  const polling = verifying && attempts < VERIFY_POLL_MAX_ATTEMPTS;
  const pollPaymentId = polling && payment ? payment.paymentIntentId : null;

  // PAY-01: reading the payment makes the backend check it with Stripe; then reload the booking.
  useEffect(() => {
    if (!pollPaymentId) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      await getPayment(pollPaymentId, { signal: controller.signal }).catch(() => null);
      if (controller.signal.aborted) return;
      setAttempts((count) => count + 1);
      setReloadKey((key) => key + 1);
    }, VERIFY_POLL_INTERVAL_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [attempts, pollPaymentId]);

  const refresh = () => {
    setLoadError(null);
    setAttempts(0);
    setReloadKey((key) => key + 1);
  };

  if (!booking && !loadError) return <PaymentPageFallback label="Loading confirmation" narrow />;

  const page = (eyebrow: string, title: string, children: ReactNode) => (
    <div className="app-container pay-page pay-page-narrow">
      <header className="pay-header">
        <Breadcrumbs
          items={[{ label: "Hotel reservations", href: ROUTES.hotelBookings }, { label: "Confirmation" }]}
        />
        <Eyebrow>{eyebrow}</Eyebrow>
        <Heading as="h1" scale="h2" className="pay-title">
          {title}
        </Heading>
      </header>
      {children}
    </div>
  );

  if (!booking) {
    const missing = loadError === "not-found";
    return page(
      "Reservation",
      missing ? "Reservation not found" : "Confirmation unavailable",
      <div className="pay-panel" role="alert">
        <EmptyState
          title={missing ? "We can't find this reservation" : "We couldn't load this reservation"}
          description={
            missing ? "It may have been removed, or it belongs to another account." : "Please try again in a moment."
          }
          action={
            missing ? (
              <ButtonLink href={ROUTES.hotelBookings} variant="secondary">
                All hotel reservations
              </ButtonLink>
            ) : (
              <Button variant="secondary" onClick={refresh}>
                Try again
              </Button>
            )
          }
        />
      </div>,
    );
  }

  if (status === "Confirmed" || status === "Completed") {
    const hotelPolicy = policies?.providers.find((provider) => provider.providerType === "hotel");
    return page(
      "Payment confirmed",
      "Your stay is reserved",
      <article className="pay-panel pay-receipt" aria-labelledby="confirmation-reference">
        <header className="pay-refund-head">
          <div>
            <h2 className="card-label" id="confirmation-reference">
              Booking reference
            </h2>
            <p className="hotel-confirmation-reference">{booking.reference}</p>
          </div>
          <Badge tone="success" dot>
            {status}
          </Badge>
        </header>

        <h3 className="hotel-section-title">{booking.hotel?.name ?? "Hotel no longer listed"}</h3>
        <StaySummary
          booking={booking}
          checkInTime={hotelPolicy?.checkInTime}
          checkOutTime={hotelPolicy?.checkOutTime}
          totalLabel="Total paid"
        />
        <dl className="hotel-detail-facts">
          <div>
            <dt>Payment</dt>
            <dd>{payment ? paymentStatusLabel(payment.status) : "—"}</dd>
          </div>
          <div>
            <dt>Policies accepted</dt>
            <dd>{formatDateTime(booking.policiesAcceptedAt)}</dd>
          </div>
        </dl>

        <footer className="pay-actions">
          <ButtonLink href={ROUTES.hotelBooking(bookingId)} variant="primary">
            View reservation details
          </ButtonLink>
          <ButtonLink href={ROUTES.hotelBookings} variant="secondary">
            All hotel reservations
          </ButtonLink>
          <LinkButton href={ROUTES.dashboard}>Back to dashboard</LinkButton>
        </footer>
      </article>,
    );
  }

  if (verifying) {
    return page(
      "Payment received",
      "Confirming your payment",
      <section className="pay-panel">
        <p className="pay-verifying" role="status" aria-live="polite">
          {polling && <Spinner />}
          {polling ? "Verifying payment with Stripe" : "Still waiting for Stripe to confirm"}
        </p>
        <p className="pay-refund-copy">
          {polling
            ? "Stripe accepted your card. Your reservation is confirmed once we've checked the result, usually within a few seconds."
            : "This is taking longer than usual. You won't be charged twice. Check again in a moment."}
        </p>
        <footer className="pay-actions">
          {!polling && (
            <Button variant="secondary" onClick={refresh}>
              Check again
            </Button>
          )}
          <LinkButton href={ROUTES.hotelBookings}>All hotel reservations</LinkButton>
        </footer>
      </section>,
    );
  }

  if (status === "Pending Payment") {
    return page(
      "Payment",
      "Your reservation isn't paid yet",
      <section className="pay-panel">
        <p className="pay-refund-copy">
          Return to checkout to finish paying. Rooms are held for 10 minutes from when you reserved them.
        </p>
        <footer className="pay-actions">
          <ButtonLink href={ROUTES.hotelBookingPay(bookingId)} variant="primary">
            Complete payment
          </ButtonLink>
          <LinkButton href={ROUTES.hotelBookings}>All hotel reservations</LinkButton>
        </footer>
      </section>,
    );
  }

  // Expired or Cancelled
  const isExpired = status === "Expired";
  const hotelHref = booking.hotel
    ? ROUTES.hotel(booking.hotel.id, {
        checkIn: booking.checkIn.slice(0, 10),
        checkOut: booking.checkOut.slice(0, 10),
      })
    : ROUTES.hotels;
  return page(
    "Reservation",
    isExpired ? "Your hold has expired" : "This reservation was cancelled",
    <section className="pay-panel">
      <p className="pay-refund-copy">
        {isExpired
          ? "Payment didn't finish within 10 minutes, so the rooms were released. If your card was charged after the hold ended, it's refunded in full automatically."
          : "This reservation is no longer active. Any refund is shown with the reservation details."}
      </p>
      <footer className="pay-actions">
        <ButtonLink href={hotelHref} variant="primary">
          Re-check room availability
        </ButtonLink>
        <LinkButton href={ROUTES.hotelBooking(bookingId)}>View reservation details</LinkButton>
      </footer>
    </section>,
  );
}
