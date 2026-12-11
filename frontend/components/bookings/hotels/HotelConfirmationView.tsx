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
import { formatCents } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { StaySummary } from "./StaySummary";
import { HotelStayCard } from "./HotelStayCard";

export interface HotelConfirmationViewProps {
  bookingId: string;
  initialBooking: HotelReservationDetail | null;
  initialPolicies: BookingPolicies | null;
}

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
    if (reloadKey === 0 && initialBooking) {
      return;
    }
    const controller = new AbortController();
    getMyHotelBooking(bookingId, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) {
          return;
        }
        setBooking(result);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        const missing = error instanceof ApiError && (error.status === 404 || error.status === 400);
        if (missing) {
          setLoadError("not-found");
        } else {
          setLoadError("error");
        }
      });
    return () => controller.abort();
  }, [bookingId, initialBooking, reloadKey]);

  useEffect(() => {
    if (policies) {
      return;
    }
    const controller = new AbortController();
    getBookingPolicies("hotel", bookingId, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) {
          setPolicies(result);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [bookingId, policies]);

  let status: ReturnType<typeof normalizeHotelStatus> | null;
  if (booking) {
    status = normalizeHotelStatus(booking.status);
  } else {
    status = null;
  }
  const payment = booking?.payment ?? null;
  const verifying =
    status === "Pending Payment" && (payment?.status === "succeeded" || payment?.status === "processing");
  const polling = verifying && attempts < VERIFY_POLL_MAX_ATTEMPTS;
  let pollPaymentId: string | null;
  if (polling && payment) {
    pollPaymentId = payment.paymentIntentId;
  } else {
    pollPaymentId = null;
  }

  useEffect(() => {
    if (!pollPaymentId) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      await getPayment(pollPaymentId, { signal: controller.signal }).catch(() => null);
      if (controller.signal.aborted) {
        return;
      }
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

  if (!booking && !loadError) {
    return <PaymentPageFallback label="Loading confirmation" narrow />;
  }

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
    let headingTitle: string;
    let emptyTitle: string;
    let emptyDescription: string;
    let emptyAction: ReactNode;
    if (missing) {
      headingTitle = "Reservation not found";
      emptyTitle = "We can't find this reservation";
      emptyDescription = "It may have been removed, or it belongs to another account.";
      emptyAction = (
        <ButtonLink href={ROUTES.hotelBookings} variant="secondary">
          All hotel reservations
        </ButtonLink>
      );
    } else {
      headingTitle = "Confirmation unavailable";
      emptyTitle = "We couldn't load this reservation";
      emptyDescription = "Please try again in a moment.";
      emptyAction = (
        <Button variant="secondary" onClick={refresh}>
          Try again
        </Button>
      );
    }
    return page(
      "Reservation",
      headingTitle,
      <div className="pay-panel" role="alert">
        <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
      </div>,
    );
  }

  if (status === "Confirmed" || status === "Completed") {
    const hotelPolicy = policies?.providers.find((provider) => provider.providerType === "hotel");
    let paymentLabel: string;
    if (payment) {
      paymentLabel = paymentStatusLabel(payment.status);
    } else {
      paymentLabel = "—";
    }
    return page(
      "Payment confirmed",
      "Your stay is reserved",
      <>
        <HotelStayCard
          reservation={booking}
          checkInTime={hotelPolicy?.checkInTime}
          checkOutTime={hotelPolicy?.checkOutTime}
        />
        <article className="pay-panel receipt-paper" aria-labelledby="hotel-receipt-title">
          <header className="pay-refund-head">
            <h2 className="card-label" id="hotel-receipt-title">Receipt</h2>
            <Badge tone="success" dot>
              {status}
            </Badge>
          </header>

          <StaySummary booking={booking} />
          <dl className="hotel-detail-facts">
            <div>
              <dt>Payment</dt>
              <dd>{paymentLabel}</dd>
            </div>
            <div>
              <dt>Policies accepted</dt>
              <dd>{formatDateTime(booking.policiesAcceptedAt)}</dd>
            </div>
          </dl>
          <p className="hotel-summary-total receipt-total">
            <span>Total paid</span>
            <span className="hotel-summary-total-amount">{formatCents(booking.total)}</span>
          </p>

          <footer className="pay-actions receipt-actions">
            <ButtonLink href={ROUTES.hotelBooking(bookingId)} variant="primary">
              View reservation details
            </ButtonLink>
            <ButtonLink href={ROUTES.hotelBookings} variant="secondary">
              All hotel reservations
            </ButtonLink>
            <LinkButton href={ROUTES.dashboard}>Back to dashboard</LinkButton>
          </footer>
        </article>
      </>,
    );
  }

  if (verifying) {
    let verifyingStatusText: string;
    let verifyingCopy: string;
    if (polling) {
      verifyingStatusText = "Verifying payment with Stripe";
      verifyingCopy =
        "Stripe accepted your card. Your reservation is confirmed once we've checked the result, usually within a few seconds.";
    } else {
      verifyingStatusText = "Still waiting for Stripe to confirm";
      verifyingCopy = "This is taking longer than usual. You won't be charged twice. Check again in a moment.";
    }
    return page(
      "Payment received",
      "Confirming your payment",
      <section className="pay-panel">
        <p className="pay-verifying" role="status" aria-live="polite">
          {polling && <Spinner />}
          {verifyingStatusText}
        </p>
        <p className="pay-refund-copy">{verifyingCopy}</p>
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

  const isExpired = status === "Expired";
  let hotelHref: string;
  if (booking.hotel) {
    hotelHref = ROUTES.hotel(booking.hotel.id, {
      checkIn: booking.checkIn.slice(0, 10),
      checkOut: booking.checkOut.slice(0, 10),
    });
  } else {
    hotelHref = ROUTES.hotels;
  }
  let searchAgainLabel = "Re-check room availability";
  if (status === "Cancelled") {
    searchAgainLabel = "Book another stay";
    hotelHref = ROUTES.hotels;
  }
  let expiredOrCancelledTitle: string;
  let expiredOrCancelledCopy: string;
  if (isExpired) {
    expiredOrCancelledTitle = "Your hold has expired";
    expiredOrCancelledCopy =
      "Payment didn't finish within 10 minutes, so the rooms were released. If your card was charged after the hold ended, it's refunded in full automatically.";
  } else {
    expiredOrCancelledTitle = "This reservation was cancelled";
    expiredOrCancelledCopy = "This reservation is no longer active. Any refund is shown with the reservation details.";
  }
  return page(
    "Reservation",
    expiredOrCancelledTitle,
    <section className="pay-panel">
      <p className="pay-refund-copy">{expiredOrCancelledCopy}</p>
      <footer className="pay-actions">
        <ButtonLink href={hotelHref} variant="primary">
          {searchAgainLabel}
        </ButtonLink>
        <LinkButton href={ROUTES.hotelBooking(bookingId)}>View reservation details</LinkButton>
      </footer>
    </section>,
  );
}
