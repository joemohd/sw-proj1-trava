"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useState,
  type ChangeEvent,
} from "react";
import {
  acceptBookingPolicies,
  ApiError,
  createPayment,
  getFlightBooking,
  getBookingPolicies,
  getFlightDetails,
  getPayment,
  retryPayment,
  type BookingPolicies,
  type FlightBookingItem,
  type FlightDetailsResponse,
  type Payment,
} from "@/lib/api";
import {
  Badge,
  Button,
  ButtonLink,
  Checkbox,
  EmptyState,
  Heading,
  HoldBanner,
} from "@/components/ui";
import { FlightStripePaymentForm } from "@/components/payments/FlightStripePaymentForm";
import { formatCents, formatDuration } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { getTestStripePublishableKey } from "@/lib/payments/stripe-config";

interface FlightCheckoutProps {
  bookingId: string;
  initialPaymentId: string;
}

function messageFrom(error: unknown, fallback: string): string {
  return error instanceof ApiError
    ? (error.messages[0] ?? fallback)
    : fallback;
}

function formatLocalTime(localTime: string) {
  return localTime.replace("T", " ");
}

function delay(milliseconds: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds));
}

function isFlightPaymentForBooking(
  candidate: Payment,
  bookingId: string,
): boolean {
  return candidate.bookingType === "flight" && candidate.bookingId === bookingId;
}

const PAYMENT_BOOKING_MISMATCH =
  "This payment is not associated with the flight booking shown.";

export function FlightCheckout({
  bookingId,
  initialPaymentId,
}: FlightCheckoutProps) {
  // PAY-01/PAY-02/FLT-22/FLT-23: acceptance is persisted, expiry locks payment, and only backend status confirms.
  const router = useRouter();
  const [booking, setBooking] = useState<FlightBookingItem | null>(null);
  const [policies, setPolicies] = useState<BookingPolicies | null>(null);
  const [segmentDetails, setSegmentDetails] = useState<
    (FlightDetailsResponse | null)[]
  >([]);
  const [segmentDetailsFailed, setSegmentDetailsFailed] = useState<boolean[]>(
    [],
  );
  const [payment, setPayment] = useState<Payment | null>(null);
  const [paymentLookupResolvedKey, setPaymentLookupResolvedKey] = useState<
    string | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [holdExpired, setHoldExpired] = useState(false);
  const [holdRemainingSeconds, setHoldRemainingSeconds] = useState(0);
  const [acceptChecked, setAcceptChecked] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [creatingPayment, setCreatingPayment] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const boundPayment =
    payment && isFlightPaymentForBooking(payment, bookingId) ? payment : null;
  const paymentLookupKey = initialPaymentId
    ? `${bookingId}:${initialPaymentId}`
    : null;
  const paymentLookupPending =
    Boolean(
      paymentLookupKey &&
        boundPayment?.id !== initialPaymentId &&
        paymentLookupResolvedKey !== paymentLookupKey,
    );

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getFlightBooking(bookingId, { signal: controller.signal }),
      getBookingPolicies("flight", bookingId, { signal: controller.signal }),
    ])
      .then(([bookingResponse, policyResponse]) => {
        if (controller.signal.aborted) return;
        setBooking(bookingResponse);
        setPolicies(policyResponse);
        void Promise.allSettled(
          bookingResponse.segments.map((segment) =>
            getFlightDetails(segment.flightId, { signal: controller.signal }),
          ),
        ).then((details) => {
          if (controller.signal.aborted) return;
          setSegmentDetails(
            details.map((result) =>
              result.status === "fulfilled" ? result.value : null,
            ),
          );
          setSegmentDetailsFailed(
            details.map((result) => result.status === "rejected"),
          );
        });
        setAcceptChecked(policyResponse.accepted);
        setHoldRemainingSeconds(
          bookingResponse.holdExpiresAt
            ? Math.max(
                0,
                Math.ceil(
                  (Date.parse(bookingResponse.holdExpiresAt) - Date.now()) / 1000,
                ),
              )
            : 0,
        );
        if (
          bookingResponse.status === "Expired" ||
          (bookingResponse.holdExpiresAt &&
            Date.parse(bookingResponse.holdExpiresAt) <= Date.now())
        ) {
          setHoldExpired(true);
        }
      })
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) {
          setError(messageFrom(caught, "Your booking could not be loaded."));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [bookingId]);

  const verifyPayment = async () => {
    if (!boundPayment?.id || verifying) return;
    setVerifying(true);
    setPaymentError(null);
    const deadline = Math.min(
      Date.now() + 60_000,
      booking?.holdExpiresAt ? Date.parse(booking.holdExpiresAt) : Date.now() + 60_000,
    );
    try {
      while (Date.now() < deadline) {
        const status = await getPayment(boundPayment.id);
        if (!isFlightPaymentForBooking(status, bookingId)) {
          setPayment(null);
          setPaymentError(PAYMENT_BOOKING_MISMATCH);
          return;
        }
        setPayment(status);
        if (status.bookingStatus === "Confirmed") {
          const confirmed = await getFlightBooking(bookingId);
          setBooking(confirmed);
          setVerifying(false);
          return;
        }
        if (status.bookingStatus === "Expired") {
          setHoldExpired(true);
          setPaymentError("The payment hold expired before the booking was confirmed.");
          setVerifying(false);
          return;
        }
        if (status.lastError) setPaymentError(status.lastError);
        await delay(2000);
      }
      const latest = await getPayment(boundPayment.id);
      if (!isFlightPaymentForBooking(latest, bookingId)) {
        setPayment(null);
        setPaymentError(PAYMENT_BOOKING_MISMATCH);
        return;
      }
      setPayment(latest);
      if (latest.bookingStatus === "Confirmed") {
        setBooking(await getFlightBooking(bookingId));
      } else {
        setPaymentError(
          "Payment is not confirmed yet. Refresh the payment status before trying again.",
        );
      }
    } catch (caught) {
      setPaymentError(
        messageFrom(caught, "Payment status could not be verified. Try refreshing the status."),
      );
    } finally {
      setVerifying(false);
    }
  };

  useEffect(() => {
    if (!initialPaymentId) return;
    let active = true;
    getPayment(initialPaymentId)
      .then((response) => {
        if (!active) return;
        if (!isFlightPaymentForBooking(response, bookingId)) {
          setPayment(null);
          setPaymentError(PAYMENT_BOOKING_MISMATCH);
          setPaymentLookupResolvedKey(`${bookingId}:${initialPaymentId}`);
          const next = new URL(window.location.href);
          next.searchParams.delete("paymentId");
          router.replace(`${next.pathname}${next.search}`, { scroll: false });
          return;
        }
        setPayment(response);
        setPaymentError(null);
        setPaymentLookupResolvedKey(`${bookingId}:${initialPaymentId}`);
        if (response.bookingStatus === "Confirmed") {
          return getFlightBooking(bookingId).then((confirmed) => {
            if (active) setBooking(confirmed);
          });
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setPayment(null);
          setPaymentError(messageFrom(caught, "Payment status could not be loaded."));
          setPaymentLookupResolvedKey(`${bookingId}:${initialPaymentId}`);
        }
      });
    return () => {
      active = false;
    };
  }, [bookingId, initialPaymentId, router]);

  useEffect(() => {
    if (!booking?.holdExpiresAt || holdExpired || booking.status !== "Pending Payment") {
      return;
    }
    if (holdRemainingSeconds <= 0) {
      const timeout = window.setTimeout(() => setHoldExpired(true), 0);
      return () => window.clearTimeout(timeout);
    }
    const timer = window.setTimeout(() => {
      setHoldRemainingSeconds((remaining) => Math.max(0, remaining - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [booking?.holdExpiresAt, booking?.status, holdExpired, holdRemainingSeconds]);

  const expired =
    holdExpired ||
    booking?.status === "Expired" ||
    (booking?.status === "Pending Payment" && holdRemainingSeconds <= 0);
  const paymentLocked = expired || booking?.status !== "Pending Payment";

  const handleAccept = async () => {
    if (!acceptChecked || accepting || expired) return;
    setAccepting(true);
    setError(null);
    try {
      const accepted = await acceptBookingPolicies("flight", bookingId);
      setPolicies(accepted);
    } catch (caught) {
      setError(messageFrom(caught, "Policy acceptance could not be saved."));
    } finally {
      setAccepting(false);
    }
  };

  const handleCreatePayment = async () => {
    if (!policies?.accepted || creatingPayment || expired || paymentLookupPending) return;
    if (!getTestStripePublishableKey()) {
      setError(
        "A Stripe test-mode publishable key is required. Set NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY to a pk_test_ value.",
      );
      return;
    }
    setCreatingPayment(true);
    setError(null);
    setPaymentError(null);
    try {
      const created = await createPayment("flight", bookingId);
      if (!isFlightPaymentForBooking(created, bookingId)) {
        setPayment(null);
        setPaymentError(PAYMENT_BOOKING_MISMATCH);
        return;
      }
      setPayment(created);
      const next = new URL(window.location.href);
      next.searchParams.set("paymentId", created.id);
      router.replace(`${next.pathname}${next.search}`);
      if (created.bookingStatus === "Confirmed") {
        setBooking(await getFlightBooking(bookingId));
      }
    } catch (caught) {
      setError(messageFrom(caught, "Payment could not be started."));
    } finally {
      setCreatingPayment(false);
    }
  };

  const handleRetry = async () => {
    if (!boundPayment || retrying || expired) return;
    setRetrying(true);
    setPaymentError(null);
    try {
      const retried = await retryPayment(boundPayment.id);
      if (!isFlightPaymentForBooking(retried, bookingId)) {
        setPayment(null);
        setPaymentError(PAYMENT_BOOKING_MISMATCH);
        return;
      }
      setPayment(retried);
      if (retried.bookingStatus === "Confirmed") {
        setBooking(await getFlightBooking(bookingId));
      }
    } catch (caught) {
      setPaymentError(messageFrom(caught, "Payment could not be retried."));
    } finally {
      setRetrying(false);
    }
  };

  const handleHoldExpired = useCallback(() => setHoldExpired(true), []);

  if (loading) {
    return (
      <div className="app-container flights-page" aria-busy="true">
        <p className="eyebrow">Checkout</p>
        <Heading as="h1">Loading your booking</Heading>
        <div className="flight-panel-skeleton" />
      </div>
    );
  }

  if (error && !booking) {
    return (
      <div className="app-container flights-page">
        <div className="flight-error-panel" role="alert">
          <Heading as="h1">Unable to open checkout</Heading>
          <p>{error}</p>
          <ButtonLink href={ROUTES.myFlightBookings} variant="secondary">My flight bookings</ButtonLink>
        </div>
      </div>
    );
  }

  if (!booking || !policies) {
    return (
      <div className="app-container flights-page">
        <EmptyState title="Booking details are unavailable" description="Return to your flight bookings or search for a new flight." />
      </div>
    );
  }

  if (booking.status === "Confirmed") {
    return (
      <div className="app-container flights-page flight-confirmation">
        <p className="eyebrow">Booking confirmed</p>
        <Heading as="h1">Your journey is confirmed</Heading>
        <p className="flights-page-intro">
          Your payment has been verified by Trava. Keep this reference with your travel documents.
        </p>
        <div className="flight-reference-panel">
          <span>Booking reference</span>
          <strong className="tabular-val">{booking.reference ?? "—"}</strong>
        </div>
        <section className="flight-confirmation-summary" aria-labelledby="confirmed-itinerary">
          <Heading as="h2" id="confirmed-itinerary" scale="h3">Flight itinerary</Heading>
          {booking.segments.map((segment, index) => (
            <article className="flight-summary-segment" key={`${segment.flightId}-${index}`}>
              <p>{index === 0 ? "Outbound" : "Return"} · {segment.cabinName}</p>
              <strong>{segment.departure.iataCode} to {segment.arrival.iataCode}</strong>
              <span>{segment.airlineName} {segment.flightNumber}</span>
              <time dateTime={segment.departure.localTime}>
                {formatLocalTime(segment.departure.localTime)} · {segment.departure.timeZone}
              </time>
              <span aria-hidden="true">to</span>
              <time dateTime={segment.arrival.localTime}>
                {formatLocalTime(segment.arrival.localTime)} · {segment.arrival.timeZone}
              </time>
            </article>
          ))}
          <p>{booking.passengers.map((passenger) => passenger.fullName).join(", ")}</p>
          <p className="flight-confirmation-paid">
            Total paid <strong className="tabular-val">{formatCents(booking.total)}</strong>
          </p>
        </section>
        <div className="flight-confirmation-actions">
          <a className="btn btn-primary" href={`/api/flight-bookings/${encodeURIComponent(booking.id)}/e-ticket`}>
            Download e-ticket (PDF)
          </a>
          <ButtonLink href={ROUTES.flightBookingSeats(booking.id)} variant="secondary">Select seats</ButtonLink>
          <ButtonLink href={ROUTES.flightBookingDetails(booking.id)} variant="ghost">View booking details</ButtonLink>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container flights-page flight-checkout-page">
      <header className="flights-page-header">
        <p className="eyebrow">Checkout · Flight booking</p>
        <Heading as="h1">Review your booking</Heading>
        <p className="flights-page-intro">
          Accept the airline policies, then complete payment before your seat hold expires.
        </p>
      </header>

      {booking.holdExpiresAt && (
        <HoldBanner
          remainingSeconds={holdRemainingSeconds}
          onExpire={handleHoldExpired}
          description="Your selected seats are reserved while you complete checkout."
          action={
            expired ? (
              <ButtonLink href={ROUTES.flights} variant="secondary">Search flights again</ButtonLink>
            ) : undefined
          }
        />
      )}
      {expired && (
        <div className="flight-expired-notice" role="alert">
          <Heading as="h2" scale="h3">This hold has expired</Heading>
          <p>Payment is locked. Search again to check current availability.</p>
          <ButtonLink href={ROUTES.flights} variant="secondary">Search flights again</ButtonLink>
        </div>
      )}
      {!expired && booking.status !== "Pending Payment" && (
        <div className="flight-expired-notice" role="status">
          <Heading as="h2" scale="h3">Payment is unavailable</Heading>
          <p>This booking is currently {booking.status}. No further payment can be made here.</p>
          <ButtonLink href={ROUTES.myFlightBookings} variant="secondary">My flight bookings</ButtonLink>
        </div>
      )}

      <div className="flight-checkout-layout">
        <div className="flight-checkout-main">
          <section className="flight-checkout-section" aria-labelledby="checkout-summary-heading">
            <p className="eyebrow">Step 1</p>
            <Heading as="h2" id="checkout-summary-heading" scale="h3">Booking summary</Heading>
            {booking.segments.map((segment, index) => {
              const details = segmentDetails[index];
              const cabin = details?.cabins.find(
                (item) => item.name === segment.cabinName,
              );
              const effectiveBagWeight =
                cabin && details
                  ? cabin.freeBagWeight > 0
                    ? cabin.freeBagWeight
                    : details.maxBagWeight
                  : null;
              return (
                <article className="flight-summary-segment" key={`${segment.flightId}-${index}`}>
                  <p>{index === 0 ? "Outbound" : "Return"} · {segment.cabinName}</p>
                  <strong>{segment.departure.iataCode} to {segment.arrival.iataCode}</strong>
                  <span>{segment.airlineName} {segment.flightNumber}</span>
                  <time dateTime={segment.departure.localTime}>
                    {formatLocalTime(segment.departure.localTime)} · {segment.departure.timeZone}
                  </time>
                  <span aria-hidden="true">to</span>
                  <time dateTime={segment.arrival.localTime}>
                    {formatLocalTime(segment.arrival.localTime)} · {segment.arrival.timeZone}
                  </time>
                  <span className="meta-text">
                    {formatDuration(segment.departure.timestamp, segment.arrival.timestamp)}
                  </span>
                  {effectiveBagWeight !== null ? (
                    <span className="meta-text">
                      Maximum weight per extra bag on this segment: {effectiveBagWeight} kg.
                    </span>
                  ) : (
                    <span className="meta-text" role={segmentDetailsFailed[index] ? "alert" : undefined}>
                      {segmentDetailsFailed[index]
                        ? "The baggage weight limit for this segment could not be loaded."
                        : segmentDetails.length > index
                          ? "The baggage weight limit for this booked cabin is unavailable."
                          : "Loading this segment's baggage weight limit."}
                    </span>
                  )}
                </article>
              );
            })}
            <ul className="flight-checkout-passengers">
              {booking.passengers.map((passenger, index) => (
                <li key={`${passenger.passportNumber}-${index}`}>
                  <span>{passenger.fullName}</span>
                  <span>{passenger.type}</span>
                  {passenger.extraBagWeights.length > 0 && (
                    <span>{passenger.extraBagWeights.length} extra bag(s)</span>
                  )}
                </li>
              ))}
            </ul>
            <dl className="flight-summary-costs">
              <div><dt>Fares</dt><dd className="tabular-val">{formatCents(booking.fareTotal)}</dd></div>
              <div><dt>Extra baggage</dt><dd className="tabular-val">{formatCents(booking.baggageFee)}</dd></div>
              <div className="flight-summary-total"><dt>Total due</dt><dd className="tabular-val">{formatCents(booking.total)}</dd></div>
            </dl>
          </section>

          <section className="flight-checkout-section" aria-labelledby="policies-heading">
            <p className="eyebrow">Step 2</p>
            <Heading as="h2" id="policies-heading" scale="h3">Airline policies</Heading>
            {policies.providers.map((provider) => (
              <div className="flight-policy-provider" key={provider.providerId}>
                <h3>{provider.name}</h3>
                <h4>Cancellation tiers</h4>
                {provider.cancellationTiers.length ? (
                  <ul className="flight-policy-list">
                    {provider.cancellationTiers.map((tier) => (
                      <li key={tier.daysBefore}>
                        <span>At least {tier.daysBefore} days before departure</span>
                        <strong className="tabular-val">{tier.refundPercentage}% refund</strong>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No cancellation refunds are available under this policy.</p>
                )}
                <p className="meta-text">A 0% refund applies when no tier matches the time remaining.</p>
                {provider.baggage && (
                  <p>
                    Extra bags cost {formatCents(provider.baggage.priceExtraBag)} per flight segment,
                    up to {provider.baggage.maxExtraBagCount} per passenger.
                  </p>
                )}
              </div>
            ))}
            <Checkbox
              label="I have read and accept the airline's cancellation and baggage policies"
              checked={acceptChecked}
              disabled={paymentLocked || policies.accepted}
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                setAcceptChecked(event.target.checked)
              }
              fieldClassName="flight-policy-checkbox"
            />
            <div className="flight-policy-actions">
              <Button
                variant="secondary"
                disabled={!acceptChecked || policies.accepted || accepting || paymentLocked}
                onClick={() => void handleAccept()}
              >
                {policies.accepted
                  ? "Policies accepted"
                  : accepting
                    ? "Saving acceptance"
                    : "Accept policies"}
              </Button>
            </div>
          </section>

          <section className="flight-checkout-section" aria-labelledby="payment-heading">
            <p className="eyebrow">Step 3</p>
            <Heading as="h2" id="payment-heading" scale="h3">Secure payment</Heading>
            <p>
              Stripe processes this test-mode payment. Card details go directly to Stripe and are not stored by Trava.
            </p>
            {paymentLookupPending && (
              <p className="meta-text" role="status">Checking for an existing payment…</p>
            )}
            {!paymentLookupPending && !boundPayment && (
              <Button
                disabled={!policies.accepted || !acceptChecked || creatingPayment || paymentLocked}
                onClick={() => void handleCreatePayment()}
              >
                {creatingPayment ? "Preparing secure payment" : "Continue to Stripe"}
              </Button>
            )}
            {!paymentLookupPending &&
              boundPayment?.clientSecret &&
              boundPayment.bookingStatus !== "Confirmed" && (
              <FlightStripePaymentForm
                clientSecret={boundPayment.clientSecret}
                paymentId={boundPayment.id}
                disabled={paymentLocked || verifying}
                onPaymentSubmitted={verifyPayment}
                onError={(message) => {
                  setPaymentError(message || null);
                  if (message && boundPayment) {
                    getPayment(boundPayment.id)
                      .then((response) => {
                        if (!isFlightPaymentForBooking(response, bookingId)) {
                          setPayment(null);
                          setPaymentError(PAYMENT_BOOKING_MISMATCH);
                          return;
                        }
                        setPayment(response);
                      })
                      .catch((caught: unknown) =>
                        setPaymentError(
                          messageFrom(caught, "Payment status could not be refreshed."),
                        ),
                      );
                  }
                }}
              />
            )}
            {!paymentLookupPending && boundPayment?.lastError && <p className="flight-error-inline" role="alert">{boundPayment.lastError}</p>}
            {!paymentLookupPending && paymentError && <p className="flight-error-inline" role="alert">{paymentError}</p>}
            {!paymentLookupPending &&
              boundPayment &&
              boundPayment.bookingStatus !== "Confirmed" && (
              <div className="flight-payment-status">
                <Badge tone={boundPayment.status === "succeeded" ? "success" : "warning"}>
                  {boundPayment.status}
                </Badge>
                {["requires_payment_method", "requires_confirmation", "requires_action"].includes(boundPayment.status) && !paymentLocked && (
                  <Button
                    variant="secondary"
                    disabled={retrying || verifying}
                    onClick={() => void handleRetry()}
                  >
                    {retrying ? "Preparing retry" : "Retry payment"}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  disabled={verifying || paymentLocked}
                  onClick={() => void verifyPayment()}
                >
                  {verifying ? "Checking with Stripe" : "Refresh payment status"}
                </Button>
              </div>
            )}
            {error && <p className="flight-error-inline" role="alert">{error}</p>}
          </section>
        </div>
        <aside className="flight-checkout-aside">
          <p className="eyebrow">Booking total</p>
          <strong className="flight-checkout-total tabular-val">{formatCents(booking.total)}</strong>
          <span className="meta-text">USD · one platform currency</span>
          <Link className="flight-cancel-link" href={ROUTES.myFlightBookings}>My flight bookings</Link>
        </aside>
      </div>
    </div>
  );
}
