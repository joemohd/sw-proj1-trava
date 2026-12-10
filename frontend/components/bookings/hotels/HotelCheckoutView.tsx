"use client";

import { Elements } from "@stripe/react-stripe-js";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import { PaymentPageFallback } from "@/components/payments/PaymentPageFallback";
import { ProviderPoliciesCard } from "@/components/payments/ProviderPoliciesCard";
import { StripePaymentForm } from "@/components/payments/StripePaymentForm";
import { classifyConflict, errorMessage, isAbortError } from "@/components/payments/payment-helpers";
import {
  Breadcrumbs,
  Button,
  ButtonLink,
  CheckIcon,
  EmptyState,
  Eyebrow,
  Heading,
  HoldBanner,
  Spinner,
} from "@/components/ui";
import {
  ApiError,
  acceptBookingPolicies,
  createPayment,
  getBookingPolicies,
  getMyHotelBooking,
  getPayment,
  normalizeHotelStatus,
  type BookingPolicies,
  type BookingStatus,
  type HotelReservationDetail,
  type Payment,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatCents } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { getElementsOptions, getStripe, isStripeTestKey } from "@/lib/stripe";
import { StaySummary } from "./StaySummary";
import { useHold } from "./useHold";

export interface HotelCheckoutViewProps {
  bookingId: string;
  /** Server-rendered data; null when the server couldn't load it (the view loads it instead). */
  initialBooking: HotelReservationDetail | null;
  initialPolicies: BookingPolicies | null;
}

type Phase =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "load-error" }
  | { kind: "cancelled" }
  | { kind: "review" }
  | { kind: "preparing" }
  | { kind: "prepare-error"; message: string }
  | { kind: "pay" }
  | { kind: "verifying" };

const VERIFY_BACKOFF_MS = [0, 1000, 1500, 2500, 4000];

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

const isSettled = (status: BookingStatus | null) => status === "Confirmed" || status === "Completed";

/**
 * Checkout for a held hotel reservation (HTL-16, HTL-17, HTL-18, PAY-01, PAY-02,
 * PAY-04): live hold, stay summary, policy acceptance, then Stripe Elements.
 * The policies card, card form and payment API come from the payments module.
 */
export function HotelCheckoutView(props: HotelCheckoutViewProps) {
  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="Hotel checkout">
      {() => <CheckoutContent key={props.bookingId} {...props} />}
    </AuthenticatedShell>
  );
}

function CheckoutContent({ bookingId, initialBooking, initialPolicies }: HotelCheckoutViewProps) {
  const router = useRouter();
  const checkboxId = useId();
  const paymentRef = useRef<HTMLElement>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [booking, setBooking] = useState(initialBooking);
  const [policies, setPolicies] = useState(initialPolicies);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: initialBooking && initialPolicies ? "review" : "loading" });
  const [accepted, setAccepted] = useState(false);
  const [acceptError, setAcceptError] = useState<string | undefined>();
  const { remaining, expired, applyDeadline, expire } = useHold(initialBooking?.holdExpiresAt);

  const goToConfirmation = useCallback(
    () => router.replace(ROUTES.hotelBookingConfirmation(bookingId)),
    [bookingId, router],
  );

  /** Turns a failed accept/pay call into the matching state (GEN-16). */
  const handleFlowError = useCallback(
    (error: unknown) => {
      if (isAbortError(error)) return;
      if (error instanceof ApiError && error.status === 404) {
        setPhase({ kind: "not-found" });
        return;
      }
      if (error instanceof ApiError && error.status === 409) {
        switch (classifyConflict(error)) {
          case "hold-expired":
            expire();
            setPhase({ kind: "review" });
            return;
          case "already-paid":
            goToConfirmation();
            return;
          case "closed":
            setPhase({ kind: "cancelled" });
            return;
          case "policies":
            setPolicies((prev) => (prev ? { ...prev, accepted: false, acceptedAt: null } : prev));
            setPhase({ kind: "review" });
            return;
        }
      }
      setPhase({
        kind: "prepare-error",
        // 5xx messages carry the payment provider's raw error, so keep those generic
        message:
          error instanceof ApiError && error.status < 500
            ? errorMessage(error, "Please try again.")
            : "Something went wrong on our side. Check your connection and try again.",
      });
    },
    [expire, goToConfirmation],
  );

  /** PAY-01: creates the booking's PaymentIntent, or picks up the existing one. */
  const preparePayment = useCallback(
    async (signal?: AbortSignal) => {
      const next = await createPayment("hotel", bookingId, { signal });
      if (signal?.aborted) return;
      setPayment(next);
      applyDeadline(next.holdExpiresAt);
      if (isSettled(next.bookingStatus) || next.status === "succeeded" || next.status === "processing") {
        setPhase({ kind: "verifying" });
        goToConfirmation();
      } else if (next.bookingStatus === "Expired") {
        expire();
        setPhase({ kind: "review" });
      } else if (next.clientSecret) {
        setPhase({ kind: "pay" });
      } else {
        setPhase({ kind: "prepare-error", message: "Stripe didn't return a payment session. Please try again." });
      }
    },
    [applyDeadline, bookingId, expire, goToConfirmation],
  );

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const firstLoad = reloadKey === 0;

    Promise.all([
      (firstLoad && initialBooking) || getMyHotelBooking(bookingId, { signal }),
      (firstLoad && initialPolicies) || getBookingPolicies("hotel", bookingId, { signal }),
    ])
      .then(async ([loadedBooking, loadedPolicies]) => {
        if (signal.aborted) return;
        setBooking(loadedBooking);
        setPolicies(loadedPolicies);
        applyDeadline(loadedBooking.holdExpiresAt);

        const status = normalizeHotelStatus(loadedBooking.status);
        if (isSettled(status)) {
          goToConfirmation();
        } else if (status === "Cancelled") {
          setPhase({ kind: "cancelled" });
        } else if (status === "Expired") {
          expire();
          setPhase({ kind: "review" });
        } else if (loadedPolicies.accepted) {
          // Back on this page mid-payment: continue where the user left off
          setPhase({ kind: "preparing" });
          await preparePayment(signal).catch((error: unknown) => {
            if (!signal.aborted) handleFlowError(error);
          });
        } else {
          setPhase({ kind: "review" });
        }
      })
      .catch((error: unknown) => {
        if (signal.aborted || isAbortError(error)) return;
        // ACC-11: someone else's booking is a plain 404
        const missing = error instanceof ApiError && (error.status === 404 || error.status === 400);
        setPhase({ kind: missing ? "not-found" : "load-error" });
      });

    return () => controller.abort();
  }, [
    applyDeadline,
    bookingId,
    expire,
    goToConfirmation,
    handleFlowError,
    initialBooking,
    initialPolicies,
    preparePayment,
    reloadKey,
  ]);

  const busy = phase.kind === "preparing" || phase.kind === "verifying";

  /** PAY-02: records the acceptance (with its time), then starts the payment. */
  const handleContinue = async () => {
    if (busy || expired) return;
    if (!accepted) {
      setAcceptError("Accept the hotel's policies to continue to payment.");
      document.getElementById(checkboxId)?.focus();
      return;
    }
    setPhase({ kind: "preparing" });
    try {
      setPolicies(await acceptBookingPolicies("hotel", bookingId));
      // GEN-16: the accept button goes away, so move focus on to the payment step
      paymentRef.current?.focus();
      await preparePayment();
    } catch (error) {
      handleFlowError(error);
    }
  };

  const handleRetryPrepare = async () => {
    if (busy || expired) return;
    setPhase({ kind: "preparing" });
    try {
      await preparePayment();
    } catch (error) {
      handleFlowError(error);
    }
  };

  /** PAY-01: Stripe accepted the card; only the backend's check confirms the booking. */
  const handleStripeSuccess = async () => {
    if (!payment) return;
    setPhase({ kind: "verifying" });
    for (const delay of VERIFY_BACKOFF_MS) {
      if (delay) await wait(delay);
      const latest = await getPayment(payment.id).catch(() => null);
      if (latest && latest.bookingStatus !== "Pending Payment") break;
    }
    // Still unverified? The confirmation page keeps checking.
    goToConfirmation();
  };

  const stripePromise = getStripe();
  const clientSecret = payment?.clientSecret ?? null;
  // Elements needs a stable options object per clientSecret
  const elementsOptions = useMemo(() => (clientSecret ? getElementsOptions(clientSecret) : null), [clientSecret]);

  if (phase.kind === "loading") return <PaymentPageFallback label="Loading checkout" />;

  const header = (
    <header className="pay-header">
      <Breadcrumbs
        items={[
          { label: "Hotel reservations", href: ROUTES.hotelBookings },
          ...(booking ? [{ label: `Ref. ${booking.reference}`, href: ROUTES.hotelBooking(bookingId) }] : []),
          { label: "Checkout" },
        ]}
      />
      <Eyebrow>Secure checkout</Eyebrow>
      <Heading as="h1" scale="h2" className="pay-title">
        Pay for your stay
      </Heading>
    </header>
  );

  const recheckLink = (size: "md" | "sm") => (
    <ButtonLink
      href={
        booking?.hotel
          ? ROUTES.hotel(booking.hotel.id, {
              checkIn: booking.checkIn.slice(0, 10),
              checkOut: booking.checkOut.slice(0, 10),
            })
          : ROUTES.hotels
      }
      variant="primary"
      size={size}
    >
      Re-check room availability
    </ButtonLink>
  );

  const closedPage = (title: string, description: string, action: ReactNode) => (
    <div className="app-container pay-page">
      {header}
      <div className="pay-panel" role="alert">
        <EmptyState title={title} description={description} action={action} />
      </div>
    </div>
  );

  if (phase.kind === "load-error") {
    return closedPage(
      "Checkout unavailable",
      "We couldn't load this reservation. Please try again in a moment.",
      <Button
        variant="secondary"
        onClick={() => {
          setPhase({ kind: "loading" });
          setReloadKey((key) => key + 1);
        }}
      >
        Try again
      </Button>,
    );
  }

  if (phase.kind === "cancelled") {
    return closedPage(
      "This reservation was cancelled",
      "There's nothing left to pay. You can check the hotel's rooms again for the same dates.",
      recheckLink("md"),
    );
  }

  if (phase.kind === "not-found" || !booking || !policies) {
    return closedPage(
      "Reservation not found",
      "It may have been removed, or it belongs to another account.",
      <ButtonLink href={ROUTES.hotelBookings} variant="secondary">
        All hotel reservations
      </ButtonLink>,
    );
  }

  const hotelPolicy = policies.providers.find((provider) => provider.providerType === "hotel");

  let paymentStep: ReactNode;
  if (phase.kind === "verifying") {
    paymentStep = <Waiting>Verifying payment with Stripe</Waiting>;
  } else if (expired && !payment) {
    paymentStep = <p className="pay-step-lede">Payment is closed because the hold has expired.</p>;
  } else if (!policies.accepted) {
    paymentStep = <p className="pay-step-lede">Accept the policies above to unlock payment.</p>;
  } else if (phase.kind === "prepare-error") {
    paymentStep = (
      <div className="pay-alert is-error" role="alert">
        <p className="pay-alert-title">Payment couldn&apos;t start</p>
        <p>{phase.message}</p>
        <div className="pay-actions">
          <Button variant="secondary" size="sm" onClick={handleRetryPrepare} disabled={expired}>
            Try again
          </Button>
        </div>
      </div>
    );
  } else if (phase.kind === "preparing" || !payment || !elementsOptions) {
    paymentStep = <Waiting>Starting a secure payment session</Waiting>;
  } else if (!stripePromise) {
    paymentStep = (
      <div className="pay-alert is-warning" role="alert">
        <p className="pay-alert-title">Card payments aren&apos;t available</p>
        <p>The Stripe publishable key isn&apos;t configured for this site.</p>
      </div>
    );
  } else {
    paymentStep = (
      <>
        <p className="pay-step-lede">Card details go straight to Stripe and never reach Trava&apos;s servers.</p>
        <Elements key={payment.clientSecret} stripe={stripePromise} options={elementsOptions}>
          <StripePaymentForm
            paymentId={payment.id}
            amountLabel={formatCents(payment.amount)}
            initialError={payment.lastError}
            disabled={expired}
            onStripeSuccess={handleStripeSuccess}
            onPaymentRefreshed={(next) => {
              setPayment(next);
              applyDeadline(next.holdExpiresAt);
            }}
            onHoldExpired={expire}
          />
        </Elements>
        {isStripeTestKey() && (
          <p className="pay-testmode meta-text">
            <span className="pay-testmode-label">Test mode</span> No real money moves. Use card{" "}
            <span className="pay-mono">4242 4242 4242 4242</span> with any future date and CVC.
          </p>
        )}
      </>
    );
  }

  return (
    <div className="app-container pay-page">
      {header}

      {/* HTL-18 */}
      {expired ? (
        <HoldBanner
          remainingSeconds={0}
          state="expired"
          description="The hold has ended and the rooms were released, so this reservation can't be paid. Check whether they're still free."
          action={recheckLink("sm")}
        />
      ) : remaining !== null ? (
        <HoldBanner
          live
          remainingSeconds={remaining}
          onExpire={expire}
          description="Your rooms are held while you pay."
        />
      ) : (
        <p className="pay-hold-pending meta-text">
          Your rooms are held for 10 minutes from when you reserved them. The countdown appears once payment starts.
        </p>
      )}

      <div className="pay-layout">
        <aside className="pay-summary" aria-labelledby="pay-summary-title">
          <div className="pay-summary-inner">
            <h2 className="hotel-section-title" id="pay-summary-title">
              {booking.hotel?.name ?? "Your stay"}
            </h2>
            <StaySummary
              booking={booking}
              checkInTime={hotelPolicy?.checkInTime}
              checkOutTime={hotelPolicy?.checkOutTime}
              totalLabel="Total due"
            />
          </div>
        </aside>

        <div className="pay-steps">
          {/* PAY-02 */}
          <section className={cn("pay-step", policies.accepted && "is-done")} aria-labelledby="pay-step-policies">
            <header className="pay-step-head">
              <span className="pay-step-index" aria-hidden="true">
                {policies.accepted ? <CheckIcon size={14} /> : "1"}
              </span>
              <h2 className="pay-step-title" id="pay-step-policies">
                Hotel policies
              </h2>
            </header>
            <p className="pay-step-lede">
              Read the cancellation policy and the check-in and check-out times before you pay.
            </p>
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
            {!policies.accepted && phase.kind === "prepare-error" && (
              <div className="pay-alert is-error" role="alert">
                <p className="pay-alert-title">Your acceptance wasn&apos;t saved</p>
                <p>{phase.message}</p>
              </div>
            )}
            {!policies.accepted && (
              <div className="pay-step-actions">
                <Button onClick={handleContinue} disabled={expired} aria-busy={busy ? "true" : undefined}>
                  {busy ? (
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

          {/* PAY-01 */}
          <section
            ref={paymentRef}
            tabIndex={-1}
            className={cn("pay-step", !policies.accepted && "is-locked")}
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
            {paymentStep}
          </section>
        </div>
      </div>
    </div>
  );
}

function Waiting({ children }: { children: string }) {
  return (
    <p className="pay-verifying" role="status" aria-live="polite">
      <Spinner /> {children}
    </p>
  );
}
