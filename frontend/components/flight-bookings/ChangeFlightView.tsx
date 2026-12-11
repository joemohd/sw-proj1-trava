"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import { RefundStatusCard } from "@/components/payments";
import { StripePaymentForm } from "@/components/payments/StripePaymentForm";
import {
  Breadcrumbs,
  Button,
  ButtonLink,
  DatePicker,
  Dialog,
  EmptyState,
  FlightRoute,
  Heading,
  HoldBanner,
  SegmentedControl,
  SkeletonBlock,
} from "@/components/ui";
import type { BookingSegment } from "@/lib/api/bookings";
import {
  changeFlight,
  getMyFlightBooking,
  type ChangeFlightResponse,
  type FlightBookingItem,
} from "@/lib/api/flight-bookings";
import { searchFlights, type FlightSearchItem } from "@/lib/api/flights";
import { formatCents, formatDuration, formatShortDateUtc, parseLocalTime } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { isStripeTestKey } from "@/lib/stripe";
import { FlightBookingUnavailable, FlightBookingsSkeleton } from "./FlightBookingStates";
import {
  bookingStatus,
  errorCopy,
  hasDeparted,
  holdSecondsLeft,
  isNotFound,
  passengerMix,
  plural,
  referenceLabel,
  routeTitle,
  segmentEndpoints,
  segmentLabel,
  todayIso,
} from "./flight-booking-helpers";

export interface ChangeFlightViewProps {
  bookingId: string;
  initialBooking: FlightBookingItem | null;
}

interface Alternative {
  flight: FlightSearchItem;
  newFare: number;
  difference: number;
  seatsLeft: number;
}

interface SearchStateIdle {
  kind: "idle";
}

interface SearchStateLoading {
  kind: "loading";
}

interface SearchStateError {
  kind: "error";
  message: string;
}

interface SearchStateDone {
  kind: "done";
  date: string;
  items: Alternative[];
}

type SearchState =
  | SearchStateIdle
  | SearchStateLoading
  | SearchStateError
  | SearchStateDone;

const MAX_RESULT_PAGES = 5;
const VERIFY_ATTEMPTS = 10;
const VERIFY_INTERVAL_MS = 1500;

function differenceLabel(cents: number): string {
  if (cents === 0) {
    return "Even exchange";
  }
  if (cents > 0) {
    return `+${formatCents(cents)} to pay`;
  }
  return `−${formatCents(-cents)} refund`;
}

function dayOffsetLabel(fromDate: string, toDate: string): string | undefined {
  const from = Date.parse(`${fromDate}T00:00:00Z`);
  const to = Date.parse(`${toDate}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) {
    return undefined;
  }
  const diff = Math.round((to - from) / 86_400_000);
  if (diff > 0) {
    return `+${diff}`;
  }
  return undefined;
}

function stopEndpoints(flight: FlightSearchItem) {
  const dep = parseLocalTime(flight.departure.localTime);
  const arr = parseLocalTime(flight.arrival.localTime);
  const dayOffset = dayOffsetLabel(dep.date, arr.date);
  return {
    dateLabel: formatShortDateUtc(dep.date || flight.departure.timestamp),
    departure: { time: dep.time, label: `${flight.departure.iataCode} · ${flight.departure.timeZone}` },
    arrival: {
      time: arr.time,
      label: `${flight.arrival.iataCode} · ${flight.arrival.timeZone}`,
      dayOffset,
    },
  };
}

function changeableSegments(booking: FlightBookingItem, now: number): number[] {
  return booking.segments
    .map((segment, index) => {
      if (hasDeparted(segment, now)) {
        return -1;
      }
      return index;
    })
    .filter((index) => index >= 0);
}

interface AltFlightAirline {
  iataCode: string;
}

interface AltFlightLike {
  airline: AltFlightAirline;
  number: string;
}

function altFlightNumber(flight: AltFlightLike): string {
  if (flight.number.startsWith(flight.airline.iataCode)) {
    return flight.number;
  }
  return `${flight.airline.iataCode} ${flight.number}`;
}

export function ChangeFlightView({ bookingId, initialBooking }: ChangeFlightViewProps) {
  const router = useRouter();
  const [booking, setBooking] = useState<FlightBookingItem | null>(initialBooking);
  const [loadState, setLoadState] = useState<"ready" | "loading" | "not-found" | "error">(() => {
    if (initialBooking) {
      return "ready";
    }
    return "loading";
  });
  const [reloadKey, setReloadKey] = useState(0);
  const [now] = useState(() => Date.now());
  const [segmentIndex, setSegmentIndex] = useState<number>(() => {
    if (initialBooking) {
      return changeableSegments(initialBooking, Date.now())[0] ?? 0;
    }
    return 0;
  });
  const [date, setDate] = useState("");
  const [dateError, setDateError] = useState<string | undefined>();
  const [search, setSearch] = useState<SearchState>({ kind: "idle" });
  const [chosen, setChosen] = useState<Alternative | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<ChangeFlightResponse | null>(null);
  const [payError, setPayError] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [holdExpired, setHoldExpired] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialBooking && reloadKey === 0) {
      return;
    }
    let active = true;
    getMyFlightBooking(bookingId)
      .then((loaded) => {
        if (!active) {
          return;
        }
        setBooking(loaded);
        setSegmentIndex(changeableSegments(loaded, Date.now())[0] ?? 0);
        setLoadState("ready");
      })
      .catch((err: unknown) => {
        if (active) {
          if (isNotFound(err)) {
            setLoadState("not-found");
          } else {
            setLoadState("error");
          }
        }
      });
    return () => {
      active = false;
    };
  }, [bookingId, initialBooking, reloadKey]);

  useEffect(() => {
    if (result) {
      resultRef.current?.focus();
    }
  }, [result]);

  const segment: BookingSegment | undefined = booking?.segments[segmentIndex];

  const bounds = (() => {
    const today = todayIso();
    if (!booking || !segment) {
      return { min: today, max: undefined as string | undefined };
    }
    if (segmentIndex === 0 && booking.segments[1]) {
      return { min: today, max: parseLocalTime(booking.segments[1].departure.localTime).date };
    }
    if (segmentIndex === 1) {
      const outboundArrival = parseLocalTime(booking.segments[0].arrival.localTime).date;
      let minDate = today;
      if (outboundArrival > today) {
        minDate = outboundArrival;
      }
      return { min: minDate, max: undefined };
    }
    return { min: today, max: undefined };
  })();

  const runSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!booking || !segment) {
      return;
    }
    if (!date) {
      setDateError("Choose the new travel date.");
      return;
    }
    if (date < bounds.min || (bounds.max && date > bounds.max)) {
      if (segmentIndex === 0 && bounds.max) {
        setDateError(`Pick a date from today until your return on ${formatShortDateUtc(bounds.max)}.`);
      } else {
        setDateError(`Pick a date on or after ${formatShortDateUtc(bounds.min)}.`);
      }
      return;
    }
    setDateError(undefined);
    setSearch({ kind: "loading" });
    const mix = passengerMix(booking.passengers);
    try {
      const params = {
        departureAirportId: segment.departure.airportId,
        arrivalAirportId: segment.arrival.airportId,
        departureDate: date,
        adults: mix.adults,
        children: mix.children,
        infants: mix.infants,
        cabin: segment.cabinName,
      };
      const first = await searchFlights({ ...params, page: 1 });
      const totalPages = Math.min(first.outbound.totalPages, MAX_RESULT_PAGES);
      const rest = await Promise.all(
        Array.from({ length: Math.max(0, totalPages - 1) }, (_, i) =>
          searchFlights({ ...params, page: i + 2 }),
        ),
      );
      const flights = first.outbound.items.concat(...rest.map((r) => r.outbound.items));
      let otherSegmentIndex = 0;
      if (segmentIndex === 0) {
        otherSegmentIndex = 1;
      }
      const other = booking.segments[otherSegmentIndex];
      const items: Alternative[] = [];
      for (const flight of flights) {
        if (flight.id === segment.flightId) {
          continue;
        }
        if (flight.airline.name !== segment.airlineName) {
          continue;
        }
        if (flight.status.toLowerCase() !== "scheduled") {
          continue;
        }
        if (other && segmentIndex === 0 && Date.parse(flight.arrival.timestamp) >= Date.parse(other.departure.timestamp)) {
          continue;
        }
        if (other && segmentIndex === 1 && Date.parse(flight.departure.timestamp) <= Date.parse(other.arrival.timestamp)) {
          continue;
        }
        const cabin = flight.cabins.find((c) => c.name === segment.cabinName);
        if (!cabin) {
          continue;
        }
        items.push({
          flight,
          newFare: cabin.totalFare,
          difference: cabin.totalFare - segment.fare,
          seatsLeft: cabin.availableSeats,
        });
      }
      items.sort((a, b) => Date.parse(a.flight.departure.timestamp) - Date.parse(b.flight.departure.timestamp));
      setSearch({ kind: "done", date, items });
    } catch (err) {
      setSearch({ kind: "error", message: errorCopy(err, "We couldn't search flights. Please try again.") });
    }
  };

  const confirmChange = async () => {
    if (!booking || !chosen) {
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const response = await changeFlight(booking.id, {
        segmentIndex,
        flightId: chosen.flight.id,
      });
      setResult(response);
      setBooking(response.booking);
      setChosen(null);
    } catch (err) {
      setSubmitError(errorCopy(err, "We couldn't change this flight. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const verifyPayment = useCallback(async () => {
    if (!booking || !result) {
      return;
    }
    setVerifying(true);
    const targetFlight = result.booking.pendingChange?.flightId;
    for (let attempt = 0; attempt < VERIFY_ATTEMPTS; attempt += 1) {
      try {
        const latest = await getMyFlightBooking(booking.id);
        const applied =
          !latest.pendingChange &&
          (!targetFlight || latest.segments[segmentIndex]?.flightId === targetFlight);
        if (applied) {
          router.push(`${ROUTES.flightBookingDetails(booking.id)}?notice=flight-changed`);
          return;
        }
        if (latest.pendingChange?.paymentStatus === "requires_payment_method") {
          setPayError("Stripe declined the payment. Try another card before the hold ends.");
          setVerifying(false);
          return;
        }
      } catch {
      }
      await new Promise((resolve) => window.setTimeout(resolve, VERIFY_INTERVAL_MS));
    }
    setVerifying(false);
    setPayError(
      "Your payment is still being confirmed. Check your booking in a minute — your current flight stays booked until it goes through.",
    );
  }, [booking, result, router, segmentIndex]);

  const onHoldExpire = useCallback(() => setHoldExpired(true), []);

  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="Change flight">
      {() => {
        if (loadState === "loading") {
          return <FlightBookingsSkeleton rows={2} />;
        }
        if (loadState !== "ready" || !booking) {
          let unavailableKind: "error" | "not-found" = "not-found";
          if (loadState === "error") {
            unavailableKind = "error";
          }
          return (
            <FlightBookingUnavailable
              kind={unavailableKind}
              onRetry={() => {
                setLoadState("loading");
                setReloadKey((k) => k + 1);
              }}
            />
          );
        }

        const status = bookingStatus(booking);
        const detailHref = ROUTES.flightBookingDetails(booking.id);
        const changeable = changeableSegments(booking, now);
        const eligible = status === "Confirmed" && changeable.length > 0;

        const crumbs = (
          <Breadcrumbs
            items={[
              { label: "My flights", href: ROUTES.myFlightBookings },
              { label: referenceLabel(booking), href: detailHref },
              { label: "Change flight" },
            ]}
          />
        );

        if (!eligible || !segment) {
          let emptyDescription = "All flights on this booking have already departed.";
          if (status !== "Confirmed") {
            emptyDescription = `Only confirmed bookings can move to another flight. This one is ${status.toLowerCase()}.`;
          }
          return (
            <div className="app-container bookings-page fb-page">
              {crumbs}
              <EmptyState
                title="This booking can't be changed"
                description={emptyDescription}
                action={
                  <ButtonLink href={detailHref} variant="secondary" size="sm">
                    Back to booking
                  </ButtonLink>
                }
              />
            </div>
          );
        }

        const current = segmentEndpoints(segment);

        if (result) {
          return (
            <div className="app-container bookings-page fb-page">
              {crumbs}
              <div ref={resultRef} tabIndex={-1} className="fb-change-result">
                <ChangeResult
                  result={result}
                  segmentIndex={segmentIndex}
                  detailHref={detailHref}
                  verifying={verifying}
                  payError={payError}
                  holdExpired={holdExpired}
                  onHoldExpire={onHoldExpire}
                  onRestart={() => {
                    setResult(null);
                    setHoldExpired(false);
                    setPayError("");
                    setSearch({ kind: "idle" });
                  }}
                  onPaymentError={setPayError}
                  onPaymentSubmitted={verifyPayment}
                />
              </div>
            </div>
          );
        }

        let searchButtonStatus: "pending" | "idle" = "idle";
        if (search.kind === "loading") {
          searchButtonStatus = "pending";
        }

        let searchResultsContent: ReactNode = null;
        if (search.kind === "loading") {
          searchResultsContent = <SkeletonBlock className="fb-skeleton-card" />;
        } else if (search.kind === "error") {
          searchResultsContent = (
            <p className="bookings-error-copy" role="alert">
              {search.message}
            </p>
          );
        } else if (search.kind === "done") {
          if (search.items.length === 0) {
            searchResultsContent = (
              <EmptyState
                title={`No other ${segment.airlineName} flights on ${formatShortDateUtc(search.date)}`}
                description={`Nothing in ${segment.cabinName} with enough seats for your party on that date. Try another day.`}
              />
            );
          } else {
            searchResultsContent = (
              <ol className="fb-alt-list">
                {search.items.map((alt) => {
                  const ends = stopEndpoints(alt.flight);
                  return (
                    <li key={alt.flight.id} className="fb-alt">
                      <div className="fb-alt-main">
                        <p className="fb-leg-meta">
                          <span>{ends.dateLabel}</span>
                          <span>
                            {alt.flight.airline.name} {altFlightNumber(alt.flight)}
                          </span>
                          <span>{plural(alt.seatsLeft, "seat", "seats")} left</span>
                        </p>
                        <FlightRoute
                          departure={ends.departure}
                          arrival={ends.arrival}
                          duration={formatDuration(alt.flight.departure.timestamp, alt.flight.arrival.timestamp)}
                          stopsLabel="Direct"
                        />
                      </div>
                      <div className="fb-alt-aside">
                        <span className="booking-card-price-label">New fare {formatCents(alt.newFare)}</span>
                        <span className="fb-diff" data-sign={Math.sign(alt.difference)}>
                          {differenceLabel(alt.difference)}
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setSubmitError(null);
                            setChosen(alt);
                          }}
                        >
                          Choose this flight
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            );
          }
        }

        let confirmButtonStatus: "pending" | "idle" = "idle";
        if (submitting) {
          confirmButtonStatus = "pending";
        }

        let confirmButtonLabel = "Confirm change";
        if (chosen && chosen.difference > 0) {
          confirmButtonLabel = "Hold seats and pay";
        }

        let chosenDifferenceNote = "No payment is needed.";
        if (chosen) {
          if (chosen.difference > 0) {
            chosenDifferenceNote =
              "The new seats are held for 10 minutes while you pay the difference. Your current flight stays booked until the payment goes through.";
          } else if (chosen.difference < 0) {
            chosenDifferenceNote = "The difference is refunded to the card you paid with, in USD.";
          }
        }

        return (
          <div className="app-container bookings-page fb-page">
            {crumbs}

            <header className="bookings-masthead">
              <div className="bookings-masthead-copy">
                <p className="eyebrow m-0">Change flight · {segment.airlineName}</p>
                <Heading as="h1">{routeTitle(booking)}</Heading>
                <p className="prose-lead">
                  Move to another {segment.airlineName} flight on the same route, in{" "}
                  {segment.cabinName}, for all {plural(booking.passengers.length, "passenger", "passengers")}.
                </p>
              </div>
              <ButtonLink href={detailHref} variant="secondary" size="sm">
                Back to booking
              </ButtonLink>
            </header>

            {booking.pendingChange && (
              <p className="fb-alert" role="status">
                An earlier change is still waiting for payment. Starting a new one
                replaces it; your current flight stays booked either way.
              </p>
            )}

            <form className="booking-dossier-card fb-change-form" onSubmit={(e) => void runSearch(e)} noValidate>
              <h2 className="booking-dossier-heading">1. Choose the flight and new date</h2>

              {booking.segments.length > 1 && (
                <SegmentedControl<string>
                  name="change-segment"
                  label="Flight to change"
                  options={booking.segments.map((s, i) => ({
                    value: String(i),
                    label: `${segmentLabel(i)} · ${s.departure.iataCode} → ${s.arrival.iataCode}`,
                    disabled: !changeable.includes(i),
                  }))}
                  value={String(segmentIndex)}
                  onChange={(value) => {
                    setSegmentIndex(Number(value));
                    setSearch({ kind: "idle" });
                    setDate("");
                  }}
                />
              )}

              <div className="fb-current-leg">
                <p className="fb-leg-meta">
                  <span className="fb-leg-label">Current {segmentLabel(segmentIndex).toLowerCase()}</span>
                  <span>{current.dateLabel}</span>
                  <span>
                    {segment.airlineName} {segment.flightNumber}
                  </span>
                  <span className="tabular-val">{formatCents(segment.fare)}</span>
                </p>
                <FlightRoute
                  departure={current.departure}
                  arrival={current.arrival}
                  duration={formatDuration(segment.departure.timestamp, segment.arrival.timestamp)}
                  stopsLabel="Direct"
                />
              </div>

              <div className="fb-change-search">
                <DatePicker
                  id="change-date"
                  label="New date"
                  hint={`Departure date at ${segment.departure.iataCode}, local time`}
                  value={date}
                  onChange={(value) => {
                    setDate(value);
                    setDateError(undefined);
                  }}
                  min={bounds.min}
                  max={bounds.max}
                  error={dateError}
                />
                <Button
                  type="submit"
                  variant="primary"
                  status={searchButtonStatus}
                  pendingLabel="Searching…"
                >
                  Search alternative flights
                </Button>
              </div>
            </form>

            {search.kind !== "idle" && (
              <section className="booking-dossier-card" aria-labelledby="alternatives-heading" aria-busy={search.kind === "loading"}>
                <h2 id="alternatives-heading" className="booking-dossier-heading">
                  2. Compare and choose
                </h2>
                {searchResultsContent}
              </section>
            )}

            <Dialog
              open={chosen !== null}
              onOpenChange={(open) => {
                if (submitting) {
                  return;
                }
                if (!open) {
                  setChosen(null);
                }
              }}
              label="3. Confirm change"
              title="Move to this flight?"
              lightDismiss={!submitting}
              dismissDisabled={submitting}
              footer={
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={submitting}
                    onClick={() => setChosen(null)}
                  >
                    Keep current flight
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    status={confirmButtonStatus}
                    pendingLabel="Changing…"
                    onClick={() => void confirmChange()}
                  >
                    {confirmButtonLabel}
                  </Button>
                </>
              }
            >
              {chosen && (
                <div className="grid gap-4 p-4 receipt-paper">
                  <dl className="booking-cancel-preview receipt-ledger">
                    <div>
                      <dt>From</dt>
                      <dd>
                        {segment.flightNumber} · {current.dateLabel} {current.departure.time}
                      </dd>
                    </div>
                    <div>
                      <dt>To</dt>
                      <dd>
                        {altFlightNumber(chosen.flight)} ·{" "}
                        {stopEndpoints(chosen.flight).dateLabel} {stopEndpoints(chosen.flight).departure.time}
                      </dd>
                    </div>
                    <div>
                      <dt>Current fare</dt>
                      <dd>{formatCents(segment.fare)}</dd>
                    </div>
                    <div>
                      <dt>New fare</dt>
                      <dd>{formatCents(chosen.newFare)}</dd>
                    </div>
                    <div className="booking-cancel-preview-amount receipt-total">
                      <dt>Fare difference</dt>
                      <dd>{differenceLabel(chosen.difference)}</dd>
                    </div>
                  </dl>
                  <p className="booking-card-meta">
                    {chosenDifferenceNote}{" "}
                    Seats on the new flight are assigned automatically; you can pick others afterwards.
                  </p>
                  {submitError && (
                    <p className="bookings-error-copy" role="alert">
                      {submitError}
                    </p>
                  )}
                </div>
              )}
            </Dialog>
          </div>
        );
      }}
    </AuthenticatedShell>
  );
}

interface ChangeResultProps {
  result: ChangeFlightResponse;
  segmentIndex: number;
  detailHref: string;
  verifying: boolean;
  payError: string;
  holdExpired: boolean;
  onHoldExpire: () => void;
  onRestart: () => void;
  onPaymentError: (message: string) => void;
  onPaymentSubmitted: () => Promise<void>;
}

function ChangeResult({
  result,
  segmentIndex,
  detailHref,
  verifying,
  payError,
  holdExpired,
  onHoldExpire,
  onRestart,
  onPaymentError,
  onPaymentSubmitted,
}: ChangeResultProps) {
  const payment = result.payment;

  if (result.outcome === "payment_required" && payment) {
    const secondsLeft = holdSecondsLeft(payment.holdExpiresAt) ?? 0;
    const expired = holdExpired || secondsLeft === 0;
    let holdState: "expired" | undefined = undefined;
    let holdDescription = `Seats on the new ${segmentLabel(segmentIndex).toLowerCase()} flight are held while you pay. Your original flight stays booked until Stripe confirms.`;
    let holdAction: ReactNode = null;
    if (expired) {
      holdState = "expired";
      holdDescription =
        "The hold on the new seats ended, so the change was dropped. Your original flight is still booked.";
      holdAction = (
        <Button type="button" variant="secondary" size="sm" onClick={onRestart}>
          Re-check available flights
        </Button>
      );
    }
    let paymentFormContent: ReactNode = (
      <Button type="button" variant="primary" onClick={() => void onPaymentSubmitted()}>
        Check payment status
      </Button>
    );
    if (payment.clientSecret && isStripeTestKey()) {
      paymentFormContent = (
        <StripePaymentForm
          clientSecret={payment.clientSecret}
          paymentId={payment.paymentIntentId}
          amountLabel={formatCents(payment.amount)}
          disabled={verifying}
          onStripeSuccess={() => void onPaymentSubmitted()}
          onError={onPaymentError}
          onHoldExpired={onHoldExpire}
        />
      );
    }
    return (
      <div className="grid gap-6">
        <Heading as="h1">Pay {formatCents(payment.amount)} to finish the change</Heading>
        <HoldBanner
          live={!expired}
          remainingSeconds={secondsLeft}
          state={holdState}
          onExpire={onHoldExpire}
          description={holdDescription}
          action={holdAction}
        />
        {!expired && (
          <section className="booking-dossier-card" aria-labelledby="pay-heading">
            <h2 id="pay-heading" className="booking-dossier-heading">
              Card payment (test mode)
            </h2>
            {paymentFormContent}
            {verifying && (
              <p className="booking-card-meta" role="status">
                Confirming your payment with Stripe…
              </p>
            )}
            {payError && (
              <p className="bookings-error-copy" role="alert">
                {payError}
              </p>
            )}
          </section>
        )}
        <Link href={detailHref} className="booking-inline-link">
          Back to booking
        </Link>
      </div>
    );
  }

  const refundIds = result.refunds.map((r) => r.id);
  const detailWithRefunds = `${detailHref}?notice=flight-changed${refundIds
    .map((id) => `&refund=${encodeURIComponent(id)}`)
    .join("")}`;

  let resultMessage = "It was an even exchange, so nothing to pay or refund.";
  if (result.fareDifference < 0) {
    if (result.refundError) {
      resultMessage = `The new fare is ${formatCents(-result.fareDifference)} lower. That amount is owed back to you.`;
    } else {
      resultMessage = `The new fare is lower, so ${formatCents(-result.fareDifference)} is being refunded to your card.`;
    }
  }

  return (
    <div className="grid gap-6">
      <div className="booking-refund-box" data-tone="success" role="status">
        <p className="m-0 font-medium text-text-primary">Flight changed</p>
        <p className="m-0 text-sm text-text-secondary">
          {resultMessage}
        </p>
      </div>
      {result.refundError && (
        <div className="booking-refund-box" data-tone="error" role="alert">
          <p className="m-0 font-medium text-text-primary">The refund needs attention</p>
          <p className="m-0 text-sm text-text-secondary">{result.refundError}</p>
        </div>
      )}
      {refundIds.map((id) => (
        <RefundStatusCard key={id} refundId={id} />
      ))}
      <div className="flex flex-wrap gap-3">
        <ButtonLink href={detailWithRefunds} variant="primary" size="sm">
          View updated booking
        </ButtonLink>
      </div>
    </div>
  );
}
