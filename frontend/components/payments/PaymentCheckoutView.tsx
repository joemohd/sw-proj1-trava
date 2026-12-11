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
import { formatShortDateUtc, parseLocalTime } from "@/lib/format";
import { flightSearchForBooking, hotelSearchForBooking } from "@/lib/bookings/recovery";
import { ROUTES } from "@/lib/routes";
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
  loginNextPath?: string;
  initialHotel?: HotelReservationDetail | null;
  initialPolicies?: BookingPolicies | null;
}

export function PaymentCheckoutView({
  type,
  bookingId,
  loginNextPath,
  initialHotel = null,
  initialPolicies = null,
}: PaymentCheckoutViewProps) {
  let mainLabel = "Hotel checkout";
  if (type === "flight") {
    mainLabel = "Flight checkout";
  }

  return (
    <AuthenticatedShell
      allowedRoles={["user"]}
      mainLabel={mainLabel}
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

interface LoadingPhase {
  kind: "loading";
}

interface NotFoundPhase {
  kind: "not-found";
}

interface LoadErrorPhase {
  kind: "load-error";
  message: string;
}

interface ClosedPhase {
  kind: "closed";
  status: BookingStatus | null;
}

interface ReviewPhase {
  kind: "review";
}

interface PreparingPhase {
  kind: "preparing";
}

interface PrepareErrorPhase {
  kind: "prepare-error";
  message: string;
}

interface PayPhase {
  kind: "pay";
}

interface VerifyingPhase {
  kind: "verifying";
}

type Phase =
  | LoadingPhase
  | NotFoundPhase
  | LoadErrorPhase
  | ClosedPhase
  | ReviewPhase
  | PreparingPhase
  | PrepareErrorPhase
  | PayPhase
  | VerifyingPhase;

interface Hold {
  deadline: string;
  remaining: number;
}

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
  const searchHref = type === "flight" ? flightSearchForBooking(flight) : hotelSearchForBooking(hotel);

  const applyHold = useCallback((deadline: string | null) => {
    if (!deadline) {
      return;
    }
    const remaining = secondsUntil(deadline, Date.now());
    setHold((prev) => {
      if (prev?.deadline === deadline) {
        return prev;
      }
      return { deadline, remaining };
    });
    if (remaining <= 0) {
      setExpired(true);
    }
  }, []);

  const handleExpire = useCallback(() => setExpired(true), []);

  const goToConfirmation = useCallback(
    (paymentId: string) => router.replace(ROUTES.paymentConfirmation(paymentId)),
    [router],
  );

  const handleFlowError = useCallback(
    (err: unknown, fallbackPhase: Phase) => {
      if (isAbortError(err)) {
        return;
      }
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
            setPolicies((prev) => {
              if (!prev) {
                return prev;
              }
              return { ...prev, accepted: false, acceptedAt: null };
            });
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

  const preparePayment = useCallback(
    async (signal?: AbortSignal) => {
      const next = await createPayment(type, bookingId, { signal });
      if (signal?.aborted) {
        return;
      }
      setPayment(next);
      applyHold(next.holdExpiresAt);

      if (isSettled(next.bookingStatus)) {
        setPhase({ kind: "verifying" });
        goToConfirmation(next.id);
      } else if (next.bookingStatus === "Expired") {
        setExpired(true);
        setPhase({ kind: "review" });
      } else if (next.status === "succeeded" || next.status === "processing") {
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

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    let loadPolicies: Promise<BookingPolicies>;
    if (reloadKey === 0 && initialPolicies) {
      loadPolicies = Promise.resolve(initialPolicies);
    } else {
      loadPolicies = getBookingPolicies(type, bookingId, { signal });
    }

    let loadHotel: Promise<HotelReservationDetail | null>;
    if (type === "hotel") {
      if (reloadKey === 0 && initialHotel) {
        loadHotel = Promise.resolve(initialHotel);
      } else {
        loadHotel = getMyHotelBooking(bookingId, { signal }).catch((err: unknown) => {
          if (isAbortError(err)) {
            throw err;
          }
          return null;
        });
      }
    } else {
      loadHotel = Promise.resolve(null);
    }

    let loadFlight: Promise<FlightBookingItem | null>;
    if (type === "flight") {
      loadFlight = getMyFlightBooking(bookingId, { signal }).catch((err: unknown) => {
        if (isAbortError(err)) {
          throw err;
        }
        return null;
      });
    } else {
      loadFlight = Promise.resolve(null);
    }

    Promise.all([loadPolicies, loadFlight, loadHotel])
      .then(async ([loadedPolicies, loadedFlight, loadedHotel]) => {
        if (signal.aborted) {
          return;
        }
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
        if (booking?.holdExpiresAt) {
          applyHold(booking.holdExpiresAt);
        }

        if (loadedPolicies.accepted) {
          setPhase({ kind: "preparing" });
          try {
            await preparePayment(signal);
          } catch (err) {
            if (!signal.aborted) {
              handleFlowError(err, { kind: "review" });
            }
          }
        } else {
          setPhase({ kind: "review" });
        }
      })
      .catch((err: unknown) => {
        if (signal.aborted || isAbortError(err)) {
          return;
        }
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

  const handleContinue = async () => {
    if (busy || expired) {
      return;
    }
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
    if (busy) {
      return;
    }
    setPhase({ kind: "preparing" });
    try {
      await preparePayment();
    } catch (err) {
      handleFlowError(err, { kind: "review" });
    }
  };

  const handleStripeSuccess = async () => {
    if (!payment) {
      return;
    }
    setPhase({ kind: "verifying" });
    for (const delay of VERIFY_BACKOFF_MS) {
      if (delay) {
        await wait(delay);
      }
      try {
        const latest = await getPayment(payment.id);
        setPayment(latest);
        if (isSettled(latest.bookingStatus)) {
          break;
        }
      } catch {
      }
    }
    goToConfirmation(payment.id);
  };

  const handlePaymentRefreshed = (next: Payment) => {
    setPayment(next);
    applyHold(next.holdExpiresAt);
  };

  const stripeConfigured = isStripeTestKey();

  let payTitle = "Pay for your stay";
  if (type === "flight") {
    payTitle = "Pay for your flight";
  }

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
        {payTitle}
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
    let closedMark: ReactNode = "—";
    let closedTitle = "This booking can't be paid";
    let closedDescription = `This booking is ${phase.status?.toLowerCase() ?? "no longer awaiting payment"}, so there's nothing to pay.`;
    if (confirmed) {
      closedMark = <CheckIcon size={18} />;
      closedTitle = "This booking is already paid";
      closedDescription = "Payment went through and the booking is confirmed. You'll find it with your bookings.";
    }
    return (
      <div className="app-container pay-page">
        {header}
        <div className="pay-panel" role="status">
          <EmptyState
            mark={closedMark}
            title={closedTitle}
            description={closedDescription}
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
  let heldItems = "rooms";
  if (type === "flight") {
    heldItems = "seats";
  }

  let holdBannerNode: ReactNode;
  if (hold || expired) {
    let remainingSeconds = hold?.remaining ?? 0;
    let holdState: "expired" | undefined;
    let holdDescription = `Your ${heldItems} are held until payment completes.`;
    if (expired) {
      remainingSeconds = 0;
      holdState = "expired";
      holdDescription = `Your ${heldItems} were released back to inventory.`;
    }
    holdBannerNode = (
      <HoldBanner
        className="pay-hold"
        live={!expired}
        remainingSeconds={remainingSeconds}
        state={holdState}
        onExpire={handleExpire}
        description={holdDescription}
      />
    );
  } else {
    holdBannerNode = (
      <p className="pay-hold-pending meta-text">
        Your {heldItems} are held for 10 minutes from when you reserved them. The
        countdown appears once payment starts.
      </p>
    );
  }

  let searchAgainLabel = "Re-check room availability";
  if (type === "flight") {
    searchAgainLabel = "Search flights again";
  }

  let summaryTotalLabel: string | null = amountLabel;
  if (totalCents === null) {
    summaryTotalLabel = null;
  }

  let stepOneIndex: ReactNode = "1";
  if (policiesAccepted) {
    stepOneIndex = <CheckIcon size={14} />;
  }

  let policiesLedeSuffix = " and when you can check in and out";
  if (type === "flight") {
    policiesLedeSuffix = " and what baggage costs";
  }

  let continueAriaBusy: "true" | undefined;
  let continueButtonContent: ReactNode = "Accept and continue to payment";
  if (phase.kind === "preparing") {
    continueAriaBusy = "true";
    continueButtonContent = (
      <>
        <Spinner /> Saving acceptance
      </>
    );
  }

  return (
    <div className="app-container pay-page">
      {header}

      {holdBannerNode}

      {expired && (
        <section className="pay-alert is-error pay-expired" role="alert" aria-labelledby="pay-expired-title">
          <p className="pay-alert-title" id="pay-expired-title">
            Your hold has expired
          </p>
          <p>
            Bookings are held for 10 minutes. This one ran out before payment, so the{" "}
            {heldItems} went back on sale. If payment arrived after the hold ended,
            any charge is refunded automatically.
          </p>
          <div className="pay-actions">
            <ButtonLink href={searchHref} variant="primary" size="sm">
              {searchAgainLabel}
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
          totalLabel={summaryTotalLabel}
        />

        <div className="pay-steps">
          <section
            className={cn("pay-step", policiesAccepted && "is-done")}
            aria-labelledby="pay-step-policies"
          >
            <header className="pay-step-head">
              <span className="pay-step-index" aria-hidden="true">
                {stepOneIndex}
              </span>
              <h2 className="pay-step-title" id="pay-step-policies">
                Provider policies
              </h2>
            </header>
            <p className="pay-step-lede">
              Read how cancellations are refunded{policiesLedeSuffix}.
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
                    if (checked) {
                      setAcceptError(undefined);
                    }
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
                  aria-busy={continueAriaBusy}
                >
                  {continueButtonContent}
                </Button>
              </div>
            )}
          </section>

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

interface PaymentStepBodyProps {
  phase: Phase;
  policiesAccepted: boolean;
  expired: boolean;
  payment: Payment | null;
  stripeReady: boolean;
  onRetryPrepare: () => void;
  children: ReactNode;
}

function PaymentStepBody({
  phase,
  policiesAccepted,
  expired,
  payment,
  stripeReady,
  onRetryPrepare,
  children,
}: PaymentStepBodyProps) {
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
    return (
      <div className="pay-alert is-warning" role="alert">
        <p className="pay-alert-title">Card payments unavailable</p>
        <p>Card payments are temporarily unavailable. Please try again later.</p>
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

interface OrderSummaryProps {
  type: PaymentBookingType;
  bookingId: string;
  flight: FlightBookingItem | null;
  hotel: HotelReservationDetail | null;
  policies: BookingPolicies | null;
  totalLabel: string | null;
}

function OrderSummary({
  type,
  bookingId,
  flight,
  hotel,
  policies,
  totalLabel,
}: OrderSummaryProps) {
  let Icon = HotelIcon;
  if (type === "flight") {
    Icon = PlaneIcon;
  }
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
    let checkInValue = checkInLabel;
    if (hotelPolicy?.checkInTime) {
      checkInValue = `${checkInLabel} · from ${hotelPolicy.checkInTime}`;
    }
    rows.push({
      label: "Check-in",
      value: checkInValue,
    });
    let checkOutValue = checkOutLabel;
    if (hotelPolicy?.checkOutTime) {
      checkOutValue = `${checkOutLabel} · by ${hotelPolicy.checkOutTime}`;
    }
    rows.push({
      label: "Check-out",
      value: checkOutValue,
    });
    let stayNightUnit = "nights";
    if (hotel.nights === 1) {
      stayNightUnit = "night";
    }
    rows.push({
      label: "Stay",
      value: `${hotel.nights} ${stayNightUnit} · ${guestsLabel(hotel.guests)}`,
    });
    hotel.rooms.forEach((room, index) => {
      let roomPriceValue = "Included";
      if (typeof room.price === "number") {
        roomPriceValue = formatPaymentAmount(room.price);
      }
      rows.push({
        label: roomLabel(room, index),
        value: roomPriceValue,
      });
    });
  }
  rows.push({
    label: "Total due",
    value: totalLabel ?? "Shown after you accept the policies",
    tone: "total",
  });

  let routeNode: ReactNode;
  if (flight && flight.segments.length > 0) {
    const multiLeg = flight.segments.length > 1;
    routeNode = (
      <div className="pay-route-list">
        {flight.segments.map((segment, index) => {
          const dep = parseLocalTime(segment.departure.localTime);
          const arr = parseLocalTime(segment.arrival.localTime);
          let legLabel = "";
          if (multiLeg) {
            if (index === 0) {
              legLabel = "Outbound";
            } else if (index === 1) {
              legLabel = "Return";
            } else {
              legLabel = `Leg ${index + 1}`;
            }
          }
          let cabinSuffix = "";
          if (segment.cabinName) {
            cabinSuffix = ` · ${segment.cabinName}`;
          }
          return (
            <div key={`${segment.flightId}-${index}`} className="pay-route">
              <Icon size={16} aria-hidden="true" />
              <div>
                {legLabel && <p className="card-label m-0">{legLabel}</p>}
                <p className="pay-route-codes">
                  {segment.departure.iataCode}
                  <span className="pay-route-line" role="img" aria-label="to" />
                  {segment.arrival.iataCode}
                </p>
                <p className="meta-text m-0">
                  {segment.flightNumber}
                  {cabinSuffix}
                </p>
                <p className="meta-text tabular-val m-0">
                  {formatShortDateUtc(dep.date)} {dep.time} ({segment.departure.timeZone}) →{" "}
                  {formatShortDateUtc(arr.date)} {arr.time} ({segment.arrival.timeZone})
                </p>
              </div>
            </div>
          );
        })}
      </div>
    );
  } else if (hotel) {
    let routeNightUnit = "nights";
    if (hotel.nights === 1) {
      routeNightUnit = "night";
    }
    routeNode = (
      <div className="pay-route">
        <Icon size={16} aria-hidden="true" />
        <p className="pay-route-codes">{hotel.hotel?.name ?? "Hotel stay"}</p>
        <p className="meta-text tabular-val">
          {formatShortDateUtc(hotel.checkIn)} – {formatShortDateUtc(hotel.checkOut)} ·{" "}
          {hotel.nights} {routeNightUnit}
        </p>
      </div>
    );
  } else {
    let fallbackTitle = "Hotel stay";
    if (type === "flight") {
      fallbackTitle = "Flight booking";
    }
    routeNode = (
      <div className="pay-route">
        <Icon size={16} aria-hidden="true" />
        <p className="pay-route-codes">{fallbackTitle}</p>
      </div>
    );
  }

  return (
    <aside className="pay-summary" aria-labelledby="pay-summary-title">
      <div className="pay-summary-inner receipt-paper">
        <h2 className="card-label" id="pay-summary-title">
          Order summary
        </h2>

        {routeNode}

        <LedgerList className="pay-ledger receipt-ledger" rows={rows} />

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
        <div className="pay-summary-inner receipt-paper">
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
