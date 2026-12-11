"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useState, type ReactNode } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Breadcrumbs,
  Button,
  ButtonLink,
  CheckIcon,
  EmptyState,
  Eyebrow,
  Heading,
  HoldBanner,
  HotelIcon,
  LedgerList,
  PlaneIcon,
  SkeletonBlock,
  SkeletonLine,
  Spinner,
  type LedgerRow,
} from "@/components/ui";
import {
  ApiError,
  PLATFORM_CURRENCY,
  acceptBookingPolicies,
  createPayment,
  getBookingPolicies,
  getMyFlightBooking,
  getMyHotelBooking,
  getPayment,
  normalizeBookingStatus,
  type BookingPolicies,
  type BookingStatus,
  type FlightBookingItem,
  type HotelReservationDetail,
  type Payment,
  type PaymentBookingType,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatShortDateUtc } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { flightBookingSearchHref } from "@/lib/flights/booking-search";
import { hotelBookingRecheckHref } from "@/lib/hotels/booking";
import { guestsLabel, roomLabel } from "@/lib/hotels/reservations";
import { isStripeTestKey } from "@/lib/stripe";
import { ProviderPoliciesCard } from "./ProviderPoliciesCard";
import { StripePaymentForm } from "./StripePaymentForm";
import {
  BOOKING_TYPE_LABEL,
  classifyConflict,
  errorMessage,
  formatPaymentAmount,
  isAbortError,
  secondsUntil,
  shortId,
  VERIFY_BACKOFF_MS,
  wait,
} from "./payment-helpers";

export interface PaymentCheckoutViewProps {
  type: PaymentBookingType;
  bookingId: string;
  /** Optional return path when redirecting to login from an alternate checkout route. */
  loginNextPath?: string;
  /** Optional server-prefetched hotel reservation (skips redundant client fetch). */
  initialHotel?: HotelReservationDetail | null;
  /** Optional server-prefetched provider policies (skips redundant client fetch). */
  initialPolicies?: BookingPolicies | null;
}

/**
 * PAY-01, PAY-02, PAY-04, FLT-22, HTL-18: unified checkout for both flight and hotel
 * Pending Payment bookings — live 10-minute hold, mandatory provider-policy acceptance,
 * then Stripe Elements.
 */
export function PaymentCheckoutView({
  type,
  bookingId,
  loginNextPath,
  initialHotel = null,
  initialPolicies = null,
}: PaymentCheckoutViewProps) {
  return (
    <AuthenticatedShell
      allowedRoles={["user"]}
      mainLabel={type === "flight" ? "Flight checkout" : "Hotel checkout"}
      loginNextPath={loginNextPath}
    >
      {() => (
        <CheckoutContent
          key={`${type}:${bookingId}`}
          type={type}
          bookingId={bookingId}
          initialHotel={initialHotel}
          initialPolicies={initialPolicies}
        />
      )}
    </AuthenticatedShell>
  );
}

type Phase =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "load-error"; message: string }
  | { kind: "closed"; status: BookingStatus | null }
  | { kind: "review" }
  | { kind: "preparing" }
  | { kind: "prepare-error"; message: string }
  | { kind: "pay" }
  | { kind: "verifying" };

type Hold = { deadline: string; remaining: number };

const isSettled = (status: BookingStatus | null) => status === "Confirmed" || status === "Completed";

function CheckoutContent({
  type,
  bookingId,
  initialHotel = null,
  initialPolicies = null,
}: PaymentCheckoutViewProps) {
  const router = useRouter();
  const checkboxId = useId();

  const [reloadKey, setReloadKey] = useState(0);
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [policies, setPolicies] = useState<BookingPolicies | null>(initialPolicies);
  const [flight, setFlight] = useState<FlightBookingItem | null>(null);
  const [hotel, setHotel] = useState<HotelReservationDetail | null>(initialHotel);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [hold, setHold] = useState<Hold | null>(null);
  const [expired, setExpired] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [acceptError, setAcceptError] = useState<string | undefined>();

  const typeLabel = BOOKING_TYPE_LABEL[type];
  const searchHref = type === "flight"
    ? flightBookingSearchHref(flight)
    : hotelBookingRecheckHref(hotel);

  /** FLT-22 / HTL-18: (re)start the live countdown only when the deadline changes. */
  const applyHold = useCallback((deadline: string | null) => {
    if (!deadline) return;
    const remaining = secondsUntil(deadline, Date.now());
    setHold((prev) => (prev?.deadline === deadline ? prev : { deadline, remaining }));
    if (remaining <= 0) setExpired(true);
  }, []);

  const handleExpire = useCallback(() => setExpired(true), []);

  const goToConfirmation = useCallback(
    (paymentId: string) => router.replace(ROUTES.paymentConfirmation(paymentId)),
    [router],
  );

  const handleFlowError = useCallback(
    (err: unknown, fallbackPhase: Phase) => {
      if (isAbortError(err)) return;
      if (err instanceof ApiError) {
        if (err.status === 404 || err.status === 400) {
          setPhase({ kind: "not-found" });
          return;
        }
        if (err.status === 409) {
          const conflict = classifyConflict(err);
          if (conflict === "hold-expired") {
            setExpired(true);
            setPhase(fallbackPhase);
            return;
          }
          if (conflict === "already-paid") {
            setPhase({ kind: "closed", status: "Confirmed" });
            return;
          }
          if (conflict === "closed") {
            setPhase({ kind: "closed", status: "Cancelled" });
            return;
          }
          if (conflict === "policies") {
            setPolicies((prev) => (prev ? { ...prev, accepted: false, acceptedAt: null } : prev));
            setPhase({ kind: "review" });
            return;
          }
        }
      }
      setPhase({
        kind: "prepare-error",
        message: errorMessage(err, "We couldn't start the payment. Check your connection and try again."),
      });
    },
    [],
  );

  /** PAY-01: create or reuse the booking's PaymentIntent. */
  const preparePayment = useCallback(
    async (signal?: AbortSignal) => {
      const next = await createPayment(type, bookingId, { signal });
      if (signal?.aborted) return;
      setPayment(next);
      applyHold(next.holdExpiresAt);

      if (isSettled(next.bookingStatus)) {
        setPhase({ kind: "verifying" });
        goToConfirmation(next.id);
      } else if (next.bookingStatus === "Expired") {
        setExpired(true);
        setPhase({ kind: "review" });
      } else if (next.status === "succeeded" || next.status === "processing") {
        // Paid in another tab or mid-verification: the confirmation page verifies it
        setPhase({ kind: "verifying" });
        goToConfirmation(next.id);
      } else if (next.clientSecret) {
        setPhase({ kind: "pay" });
      } else {
        setPhase({ kind: "prepare-error", message: "Stripe didn't return a payment session. Please try again." });
      }
    },
    [applyHold, bookingId, goToConfirmation, type],
  );

  // Initial load: policies + booking summary (reuses SSR-prefetched hotel data on first load)
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    const loadPolicies =
      reloadKey === 0 && initialPolicies
        ? Promise.resolve(initialPolicies)
        : getBookingPolicies(type, bookingId, { signal });

    const loadHotel =
      type === "hotel"
        ? reloadKey === 0 && initialHotel
          ? Promise.resolve(initialHotel)
          : getMyHotelBooking(bookingId, { signal }).catch((err: unknown) => {
              if (isAbortError(err)) throw err;
              return null;
            })
        : Promise.resolve(null);

    Promise.all([
      loadPolicies,
      type === "flight"
        ? getMyFlightBooking(bookingId, { signal }).catch((err: unknown) => {
            if (isAbortError(err)) throw err;
            return null;
          })
        : Promise.resolve(null),
      loadHotel,
    ])
      .then(async ([loadedPolicies, loadedFlight, loadedHotel]) => {
        if (signal.aborted) return;
        setPolicies(loadedPolicies);
        setFlight(loadedFlight);
        setHotel(loadedHotel);

        const booking = loadedFlight ?? loadedHotel;
        const status = normalizeBookingStatus(booking?.status);
        if (status === "Expired") {
          setExpired(true);
          setPhase({ kind: "review" });
          return;
        }
        if (status && status !== "Pending Payment") {
          setPhase({ kind: "closed", status });
          return;
        }
        if (booking?.holdExpiresAt) applyHold(booking.holdExpiresAt);

        if (loadedPolicies.accepted) {
          setPhase({ kind: "preparing" });
          try {
            await preparePayment(signal);
          } catch (err) {
            if (!signal.aborted) handleFlowError(err, { kind: "review" });
          }
        } else {
          setPhase({ kind: "review" });
        }
      })
      .catch((err: unknown) => {
        if (signal.aborted || isAbortError(err)) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 400 || err.status === 403)) {
          setPhase({ kind: "not-found" });
        } else {
          setPhase({
            kind: "load-error",
            message: errorMessage(err, "We couldn't load this booking right now."),
          });
        }
      });

    return () => controller.abort();
  }, [applyHold, bookingId, handleFlowError, initialHotel, initialPolicies, preparePayment, reloadKey, type]);

  const busy = phase.kind === "preparing" || phase.kind === "verifying";

  /** PAY-02: record acceptance (with timestamp), then start the payment. */
  const handleContinue = async () => {
    if (busy || expired) return;
    if (!accepted) {
      setAcceptError("Accept the provider policies to continue to payment.");
      document.getElementById(checkboxId)?.focus();
      return;
    }
    setAcceptError(undefined);
    setPhase({ kind: "preparing" });
    try {
      setPolicies(await acceptBookingPolicies(type, bookingId));
      await preparePayment();
    } catch (err) {
      handleFlowError(err, { kind: "review" });
    }
  };

  const handleRetryPrepare = async () => {
    if (busy) return;
    setPhase({ kind: "preparing" });
    try {
      await preparePayment();
    } catch (err) {
      handleFlowError(err, { kind: "review" });
    }
  };

  /** PAY-01: Stripe said yes — confirm the backend verified it before showing success. */
  const handleStripeSuccess = async () => {
    if (!payment) return;
    setPhase({ kind: "verifying" });
    for (const delay of VERIFY_BACKOFF_MS) {
      if (delay) await wait(delay);
      try {
        const latest = await getPayment(payment.id);
        setPayment(latest);
        if (isSettled(latest.bookingStatus)) break;
      } catch {
        // Keep trying; the confirmation page has its own refresh
      }
    }
    goToConfirmation(payment.id);
  };

  const handlePaymentRefreshed = (next: Payment) => {
    setPayment(next);
    applyHold(next.holdExpiresAt);
  };

  const stripeConfigured = isStripeTestKey();

  const header = (
    <header className="pay-header">
      <Breadcrumbs
        items={[
          { label: "Dashboard", href: ROUTES.dashboard },
          { label: "Bookings", href: ROUTES.bookings },
          { label: "Checkout" },
        ]}
      />
      <Eyebrow>Secure checkout</Eyebrow>
      <Heading as="h1" scale="h2" className="pay-title">
        {type === "flight" ? "Pay for your flight" : "Pay for your stay"}
      </Heading>
      <p className="meta-text tabular-val">
        {typeLabel} booking <span className="pay-mono">{shortId(bookingId)}</span>
      </p>
    </header>
  );

  if (phase.kind === "loading") {
    return (
      <div className="app-container pay-page">
        {header}
        <CheckoutSkeleton />
      </div>
    );
  }

  if (phase.kind === "not-found") {
    return (
      <div className="app-container pay-page">
        {header}
        <div className="pay-panel" role="alert">
          <EmptyState
            title="Booking not found"
            description="This booking doesn't exist or isn't linked to your account."
            action={
              <ButtonLink href={ROUTES.bookings} variant="secondary">
                View my bookings
              </ButtonLink>
            }
          />
        </div>
      </div>
    );
  }

  if (phase.kind === "load-error") {
    return (
      <div className="app-container pay-page">
        {header}
        <div className="pay-panel" role="alert">
          <EmptyState
            mark="!"
            title="Couldn't load checkout"
            description={phase.message}
            action={
              <Button variant="secondary" onClick={() => {
                setPhase({ kind: "loading" });
                setReloadKey((key) => key + 1);
              }}>
                Try again
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  if (phase.kind === "closed") {
    const confirmed = isSettled(phase.status);
    return (
      <div className="app-container pay-page">
        {header}
        <div className="pay-panel" role="status">
          <EmptyState
            mark={confirmed ? <CheckIcon size={18} /> : "—"}
            title={confirmed ? "This booking is already paid" : "This booking can't be paid"}
            description={
              confirmed
                ? "Payment went through and the booking is confirmed. You'll find it with your bookings."
                : `This booking is ${phase.status?.toLowerCase() ?? "no longer awaiting payment"}, so there's nothing to pay.`
            }
            action={
              <ButtonLink href={ROUTES.bookings} variant="primary">
                View my bookings
              </ButtonLink>
            }
          />
        </div>
      </div>
    );
  }

  const policiesAccepted = Boolean(policies?.accepted);
  const totalCents = payment?.amount ?? flight?.total ?? hotel?.total ?? null;
  const currency = payment?.currency ?? PLATFORM_CURRENCY;
  const amountLabel = formatPaymentAmount(totalCents, currency);
  const heldItems = type === "flight" ? "seats" : "rooms";

  return (
    <div className="app-container pay-page">
      {header}

      {/* FLT-22 / HTL-18: live 10-minute hold */}
      {hold || expired ? (
        <HoldBanner
          className="pay-hold"
          live={!expired}
          remainingSeconds={expired ? 0 : (hold?.remaining ?? 0)}
          state={expired ? "expired" : undefined}
          onExpire={handleExpire}
          description={
            expired
              ? `Your ${heldItems} were released back to inventory.`
              : `Your ${heldItems} are held until payment completes.`
          }
        />
      ) : (
        <p className="pay-hold-pending meta-text">
          Your {heldItems} are held for 10 minutes from when you reserved them. The
          countdown appears once payment starts.
        </p>
      )}

      {expired && (
        <section className="pay-alert is-error pay-expired" role="alert" aria-labelledby="pay-expired-title">
          <p className="pay-alert-title" id="pay-expired-title">
            Your hold has expired
          </p>
          <p>
            Bookings are held for 10 minutes. This one ran out before payment, so the{" "}
            {heldItems} went back on sale and you haven&apos;t been charged. Search again to
            make a new booking.
          </p>
          <div className="pay-actions">
            <ButtonLink href={searchHref} variant="primary" size="sm">
              {type === "flight" ? "Search flights again" : "Re-check room availability"}
            </ButtonLink>
            <ButtonLink href={ROUTES.bookings} variant="secondary" size="sm">
              View my bookings
            </ButtonLink>
          </div>
        </section>
      )}

      <div className="pay-layout">
        <OrderSummary
          type={type}
          bookingId={bookingId}
          flight={flight}
          hotel={hotel}
          policies={policies}
          totalLabel={totalCents === null ? null : amountLabel}
        />

        <div className="pay-steps">
          {/* Step 1 — PAY-02 */}
          <section
            className={cn("pay-step", policiesAccepted && "is-done")}
            aria-labelledby="pay-step-policies"
          >
            <header className="pay-step-head">
              <span className="pay-step-index" aria-hidden="true">
                {policiesAccepted ? <CheckIcon size={14} /> : "1"}
              </span>
              <h2 className="pay-step-title" id="pay-step-policies">
                Provider policies
              </h2>
            </header>
            <p className="pay-step-lede">
              Read how cancellations are refunded
              {type === "flight" ? " and what baggage costs" : " and when you can check in and out"}.
            </p>
            {policies && (
              <ProviderPoliciesCard
                providers={policies.providers}
                acceptedAt={policies.acceptedAt}
                acceptance={{
                  id: checkboxId,
                  checked: accepted,
                  onCheckedChange: (checked) => {
                    setAccepted(checked);
                    if (checked) setAcceptError(undefined);
                  },
                  error: acceptError,
                  disabled: expired || busy,
                }}
              />
            )}
            {!policiesAccepted && (
              <div className="pay-step-actions">
                <Button
                  onClick={handleContinue}
                  disabled={expired || busy}
                  aria-busy={phase.kind === "preparing" ? "true" : undefined}
                >
                  {phase.kind === "preparing" ? (
                    <>
                      <Spinner /> Saving acceptance
                    </>
                  ) : (
                    "Accept and continue to payment"
                  )}
                </Button>
              </div>
            )}
          </section>

          {/* Step 2 — PAY-01 */}
          <section
            className={cn("pay-step", !policiesAccepted && "is-locked")}
            aria-labelledby="pay-step-payment"
          >
            <header className="pay-step-head">
              <span className="pay-step-index" aria-hidden="true">
                2
              </span>
              <h2 className="pay-step-title" id="pay-step-payment">
                Payment
              </h2>
            </header>

            <PaymentStepBody
              phase={phase}
              policiesAccepted={policiesAccepted}
              expired={expired}
              payment={payment}
              amountLabel={amountLabel}
              stripeReady={stripeConfigured}
              onRetryPrepare={handleRetryPrepare}
            >
              {stripeConfigured && payment?.clientSecret && (
                <StripePaymentForm
                  clientSecret={payment.clientSecret}
                  paymentId={payment.id}
                  amountLabel={amountLabel}
                  initialError={payment.lastError}
                  disabled={expired}
                  onStripeSuccess={handleStripeSuccess}
                  onPaymentRefreshed={handlePaymentRefreshed}
                  onHoldExpired={handleExpire}
                />
              )}
            </PaymentStepBody>
          </section>
        </div>
      </div>
    </div>
  );
}

function PaymentStepBody({
  phase,
  policiesAccepted,
  expired,
  payment,
  amountLabel,
  stripeReady,
  onRetryPrepare,
  children,
}: {
  phase: Phase;
  policiesAccepted: boolean;
  expired: boolean;
  payment: Payment | null;
  amountLabel: string;
  stripeReady: boolean;
  onRetryPrepare: () => void;
  children: ReactNode;
}) {
  if (!policiesAccepted) {
    return <p className="pay-step-lede">Accept the policies above to unlock payment.</p>;
  }

  if (phase.kind === "verifying") {
    return (
      <p className="pay-verifying" role="status" aria-live="polite">
        <Spinner /> Verifying payment with Stripe
      </p>
    );
  }

  if (phase.kind === "preparing" || (!payment && phase.kind !== "prepare-error")) {
    return (
      <p className="pay-verifying" role="status" aria-live="polite">
        <Spinner /> Starting a secure payment session
      </p>
    );
  }

  if (phase.kind === "prepare-error") {
    return (
      <div className="pay-alert is-error" role="alert">
        <p className="pay-alert-title">Payment couldn&apos;t start</p>
        <p>{phase.message}</p>
        {!expired && (
          <div className="pay-actions">
            <Button variant="secondary" size="sm" onClick={onRetryPrepare}>
              Try again
            </Button>
          </div>
        )}
      </div>
    );
  }

  if (!stripeReady) {
    // Graceful config fallback for local development
    return (
      <div className="pay-alert is-warning" role="alert">
        <p className="pay-alert-title">Card payments aren&apos;t configured</p>
        <p>
          Set <code>NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY</code> to a Stripe test key
          (<code>pk_test_…</code>) in <code>frontend/.env.local</code> and restart the dev
          server to take a payment of {amountLabel}.
        </p>
      </div>
    );
  }

  return (
    <>
      <p className="pay-step-lede">
        Card details go straight to Stripe and never reach Trava&apos;s servers.
      </p>
      {children}
      <p className="pay-testmode meta-text">
        <span className="pay-testmode-label">Test mode</span> No real money moves. Use card{" "}
        <span className="pay-mono">4242 4242 4242 4242</span> with any future date and CVC, or{" "}
        <span className="pay-mono">4000 0000 0000 0002</span> to see a decline.
      </p>
    </>
  );
}

function OrderSummary({
  type,
  bookingId,
  flight,
  hotel,
  policies,
  totalLabel,
}: {
  type: PaymentBookingType;
  bookingId: string;
  flight: FlightBookingItem | null;
  hotel: HotelReservationDetail | null;
  policies: BookingPolicies | null;
  totalLabel: string | null;
}) {
  const Icon = type === "flight" ? PlaneIcon : HotelIcon;
  const first = flight?.segments[0];
  const last = flight?.segments[flight.segments.length - 1];
  const hotelPolicy = policies?.providers[0];

  const rows: LedgerRow[] = [
    { label: "Booking", value: BOOKING_TYPE_LABEL[type] },
    { label: "Booking ID", value: <span className="pay-mono">{shortId(bookingId)}</span> },
  ];
  if (flight) {
    rows.push({ label: "Passengers", value: String(flight.passengers.length) });
    rows.push({ label: "Fares", value: formatPaymentAmount(flight.fareTotal) });
    if (flight.baggageFee > 0) {
      rows.push({ label: "Extra baggage", value: formatPaymentAmount(flight.baggageFee) });
    }
  }
  if (hotel) {
    const checkInLabel = formatShortDateUtc(hotel.checkIn);
    const checkOutLabel = formatShortDateUtc(hotel.checkOut);
    rows.push({
      label: "Check-in",
      value: hotelPolicy?.checkInTime
        ? `${checkInLabel} · from ${hotelPolicy.checkInTime}`
        : checkInLabel,
    });
    rows.push({
      label: "Check-out",
      value: hotelPolicy?.checkOutTime
        ? `${checkOutLabel} · by ${hotelPolicy.checkOutTime}`
        : checkOutLabel,
    });
    rows.push({
      label: "Stay",
      value: `${hotel.nights} ${hotel.nights === 1 ? "night" : "nights"} · ${guestsLabel(hotel.guests)}`,
    });
    hotel.rooms.forEach((room, index) => {
      rows.push({
        label: roomLabel(room, index),
        value: typeof room.price === "number" ? formatPaymentAmount(room.price) : "Included",
      });
    });
  }
  rows.push({
    label: "Total due",
    value: totalLabel ?? "Shown after you accept the policies",
    tone: "total",
  });

  return (
    <aside className="pay-summary" aria-labelledby="pay-summary-title">
      <div className="pay-summary-inner">
        <h2 className="card-label" id="pay-summary-title">
          Order summary
        </h2>

        {first && last ? (
          <div className="pay-route">
            <Icon size={16} aria-hidden="true" />
            <p className="pay-route-codes">
              {first.departure.iataCode}
              <span className="pay-route-line" role="img" aria-label="to" />
              {last.arrival.iataCode}
            </p>
            <p className="meta-text">
              {flight?.segments.map((segment) => segment.flightNumber).join(" · ")}
              {first.cabinName ? ` · ${first.cabinName}` : ""}
            </p>
          </div>
        ) : hotel ? (
          <div className="pay-route">
            <Icon size={16} aria-hidden="true" />
            <p className="pay-route-codes">{hotel.hotel?.name ?? "Hotel stay"}</p>
            <p className="meta-text tabular-val">
              {formatShortDateUtc(hotel.checkIn)} – {formatShortDateUtc(hotel.checkOut)} ·{" "}
              {hotel.nights} {hotel.nights === 1 ? "night" : "nights"}
            </p>
          </div>
        ) : (
          <div className="pay-route">
            <Icon size={16} aria-hidden="true" />
            <p className="pay-route-codes">{type === "flight" ? "Flight booking" : "Hotel stay"}</p>
          </div>
        )}

        <LedgerList className="pay-ledger" rows={rows} />

        <p className="meta-text pay-currency-note">
          Charged in {PLATFORM_CURRENCY.toUpperCase()}, the single platform currency. No
          conversion fees from Trava.
        </p>
      </div>
    </aside>
  );
}

function CheckoutSkeleton() {
  return (
    <div className="pay-layout" role="status" aria-busy="true" aria-label="Loading checkout">
      <div className="pay-summary">
        <div className="pay-summary-inner">
          <SkeletonLine variant="short" />
          <SkeletonLine variant="title" />
          <SkeletonBlock className="pay-skeleton-ledger" />
        </div>
      </div>
      <div className="pay-steps">
        <div className="pay-step">
          <SkeletonLine variant="title" />
          <SkeletonLine />
          <SkeletonBlock className="pay-skeleton-policies" />
        </div>
      </div>
    </div>
  );
}
