"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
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

/** A same-route, same-airline, same-cabin alternative with its fare difference. */
interface Alternative {
  flight: FlightSearchItem;
  newFare: number;
  difference: number;
  seatsLeft: number;
}

type SearchState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "done"; date: string; items: Alternative[] };

const MAX_RESULT_PAGES = 5;
const VERIFY_ATTEMPTS = 10;
const VERIFY_INTERVAL_MS = 1500;

function differenceLabel(cents: number): string {
  if (cents === 0) return "Even exchange";
  return cents > 0 ? `+${formatCents(cents)} to pay` : `−${formatCents(-cents)} refund`;
}

function stopEndpoints(flight: FlightSearchItem) {
  const dep = parseLocalTime(flight.departure.localTime);
  const arr = parseLocalTime(flight.arrival.localTime);
  return {
    dateLabel: formatShortDateUtc(dep.date || flight.departure.timestamp),
    departure: { time: dep.time, label: `${flight.departure.iataCode} · ${flight.departure.timeZone}` },
    arrival: {
      time: arr.time,
      label: `${flight.arrival.iataCode} · ${flight.arrival.timeZone}`,
      dayOffset: arr.date > dep.date ? "+1" : undefined,
    },
  };
}

/** Changeable legs: not departed; outbound must be changed while it's still ahead (FLT-27). */
function changeableSegments(booking: FlightBookingItem, now: number): number[] {
  return booking.segments
    .map((segment, index) => (hasDeparted(segment, now) ? -1 : index))
    .filter((index) => index >= 0);
}

/**
 * Change flight / date (FLT-27, PAY-01, PAY-03, GEN-03, GEN-06): search the
 * same route, airline and cabin on a new date, compare fares, confirm, then
 * either finish at once (even / lower fare, refund tracked) or pay the
 * difference with Stripe Elements while the new seats are held for 10 minutes.
 */
/** Same format as booking segments ("NC 401"), so old and new flights read alike. */
function altFlightNumber(flight: { airline: { iataCode: string }; number: string }): string {
  return flight.number.startsWith(flight.airline.iataCode) ? flight.number : `${flight.airline.iataCode} ${flight.number}`;
}

export function ChangeFlightView({ bookingId, initialBooking }: ChangeFlightViewProps) {
  const router = useRouter();
  const [booking, setBooking] = useState<FlightBookingItem | null>(initialBooking);
  const [loadState, setLoadState] = useState<"ready" | "loading" | "not-found" | "error">(
    initialBooking ? "ready" : "loading",
  );
  const [reloadKey, setReloadKey] = useState(0);
  const [now] = useState(() => Date.now());
  const [segmentIndex, setSegmentIndex] = useState<number>(() =>
    initialBooking ? (changeableSegments(initialBooking, Date.now())[0] ?? 0) : 0,
  );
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
    if (initialBooking && reloadKey === 0) return;
    let active = true;
    getMyFlightBooking(bookingId)
      .then((loaded) => {
        if (!active) return;
        setBooking(loaded);
        setSegmentIndex(changeableSegments(loaded, Date.now())[0] ?? 0);
        setLoadState("ready");
      })
      .catch((err: unknown) => {
        if (active) setLoadState(isNotFound(err) ? "not-found" : "error");
      });
    return () => {
      active = false;
    };
  }, [bookingId, initialBooking, reloadKey]);

  useEffect(() => {
    if (result) resultRef.current?.focus();
  }, [result]);

  const segment: BookingSegment | undefined = booking?.segments[segmentIndex];

  /** Date bounds that keep a round trip in order (outbound before return). */
  const bounds = (() => {
    const today = todayIso();
    if (!booking || !segment) return { min: today, max: undefined as string | undefined };
    if (segmentIndex === 0 && booking.segments[1]) {
      return { min: today, max: parseLocalTime(booking.segments[1].departure.localTime).date };
    }
    if (segmentIndex === 1) {
      const outboundArrival = parseLocalTime(booking.segments[0].arrival.localTime).date;
      return { min: outboundArrival > today ? outboundArrival : today, max: undefined };
    }
    return { min: today, max: undefined };
  })();

  const runSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!booking || !segment) return;
    if (!date) {
      setDateError("Choose the new travel date.");
      return;
    }
    if (date < bounds.min || (bounds.max && date > bounds.max)) {
      setDateError(
        segmentIndex === 0 && bounds.max
          ? `Pick a date from today until your return on ${formatShortDateUtc(bounds.max)}.`
          : `Pick a date on or after ${formatShortDateUtc(bounds.min)}.`,
      );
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
      const other = booking.segments[segmentIndex === 0 ? 1 : 0];
      const items: Alternative[] = [];
      for (const flight of flights) {
        if (flight.id === segment.flightId) continue;
        if (flight.airline.name !== segment.airlineName) continue;
        if (flight.status.toLowerCase() !== "scheduled") continue;
        // Keep the round trip in order: outbound lands before the return leaves.
        if (other && segmentIndex === 0 && Date.parse(flight.arrival.timestamp) >= Date.parse(other.departure.timestamp)) continue;
        if (other && segmentIndex === 1 && Date.parse(flight.departure.timestamp) <= Date.parse(other.arrival.timestamp)) continue;
        const cabin = flight.cabins.find((c) => c.name === segment.cabinName);
        if (!cabin) continue;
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
    if (!booking || !chosen) return;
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

  /** PAY-01: the backend applies the change once Stripe reports success; re-read until it has. */
  const verifyPayment = useCallback(async () => {
    if (!booking || !result) return;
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
        // Keep polling; a transient error shouldn't lose a successful payment.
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
        if (loadState === "loading") return <FlightBookingsSkeleton rows={2} />;
        if (loadState !== "ready" || !booking) {
          return (
            <FlightBookingUnavailable
              kind={loadState === "error" ? "error" : "not-found"}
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
          return (
            <div className="app-container bookings-page fb-page">
              {crumbs}
              <EmptyState
                title="This booking can't be changed"
                description={
                  status !== "Confirmed"
                    ? `Only confirmed bookings can move to another flight. This one is ${status.toLowerCase()}.`
                    : "All flights on this booking have already departed."
                }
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
                  onPaymentError={setPayError}
                  onPaymentSubmitted={verifyPayment}
                />
              </div>
            </div>
          );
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
                  status={search.kind === "loading" ? "pending" : "idle"}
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
                {search.kind === "loading" ? (
                  <SkeletonBlock className="fb-skeleton-card" />
                ) : search.kind === "error" ? (
                  <p className="bookings-error-copy" role="alert">
                    {search.message}
                  </p>
                ) : search.items.length === 0 ? (
                  <EmptyState
                    title={`No other ${segment.airlineName} flights on ${formatShortDateUtc(search.date)}`}
                    description={`Nothing in ${segment.cabinName} with enough seats for your party on that date. Try another day.`}
                  />
                ) : (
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
                )}
              </section>
            )}

            <Dialog
              open={chosen !== null}
              onOpenChange={(open) => {
                if (!open && !submitting) setChosen(null);
              }}
              label="3. Confirm change"
              title="Move to this flight?"
              lightDismiss={!submitting}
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
                    status={submitting ? "pending" : "idle"}
                    pendingLabel="Changing…"
                    onClick={() => void confirmChange()}
                  >
                    {chosen && chosen.difference > 0 ? "Hold seats and pay" : "Confirm change"}
                  </Button>
                </>
              }
            >
              {chosen && (
                <div className="grid gap-4">
                  <dl className="booking-cancel-preview">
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
                    <div className="booking-cancel-preview-amount">
                      <dt>Fare difference</dt>
                      <dd>{differenceLabel(chosen.difference)}</dd>
                    </div>
                  </dl>
                  <p className="booking-card-meta">
                    {chosen.difference > 0
                      ? "The new seats are held for 10 minutes while you pay the difference. Your current flight stays booked until the payment goes through."
                      : chosen.difference < 0
                        ? "The difference is refunded to the card you paid with, in USD."
                        : "No payment is needed."}{" "}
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

function ChangeResult({
  result,
  segmentIndex,
  detailHref,
  verifying,
  payError,
  holdExpired,
  onHoldExpire,
  onPaymentError,
  onPaymentSubmitted,
}: {
  result: ChangeFlightResponse;
  segmentIndex: number;
  detailHref: string;
  verifying: boolean;
  payError: string;
  holdExpired: boolean;
  onHoldExpire: () => void;
  onPaymentError: (message: string) => void;
  onPaymentSubmitted: () => Promise<void>;
}) {
  const payment = result.payment;

  if (result.outcome === "payment_required" && payment) {
    const secondsLeft = holdSecondsLeft(payment.holdExpiresAt) ?? 0;
    const expired = holdExpired || secondsLeft === 0;
    return (
      <div className="grid gap-6">
        <Heading as="h1">Pay {formatCents(payment.amount)} to finish the change</Heading>
        <HoldBanner
          live={!expired}
          remainingSeconds={secondsLeft}
          state={expired ? "expired" : undefined}
          onExpire={onHoldExpire}
          description={
            expired
              ? "The hold on the new seats ended, so the change was dropped. Your original flight is still booked."
              : `Seats on the new ${segmentLabel(segmentIndex).toLowerCase()} flight are held while you pay. Your original flight stays booked until Stripe confirms.`
          }
        />
        {!expired && (
          <section className="booking-dossier-card" aria-labelledby="pay-heading">
            <h2 id="pay-heading" className="booking-dossier-heading">
              Card payment (test mode)
            </h2>
            {payment.clientSecret && isStripeTestKey() ? (
              <StripePaymentForm
                clientSecret={payment.clientSecret}
                paymentId={payment.paymentIntentId}
                amountLabel={formatCents(payment.amount)}
                disabled={verifying}
                onStripeSuccess={() => void onPaymentSubmitted()}
                onError={onPaymentError}
                onHoldExpired={onHoldExpire}
              />
            ) : (
              <Button type="button" variant="primary" onClick={() => void onPaymentSubmitted()}>
                Check payment status
              </Button>
            )}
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

  return (
    <div className="grid gap-6">
      <div className="booking-refund-box" data-tone="success" role="status">
        <p className="m-0 font-medium text-text-primary">Flight changed</p>
        <p className="m-0 text-sm text-text-secondary">
          {result.fareDifference < 0
            ? result.refundError
              ? `The new fare is ${formatCents(-result.fareDifference)} lower. That amount is owed back to you.`
              : `The new fare is lower, so ${formatCents(-result.fareDifference)} is being refunded to your card.`
            : "It was an even exchange, so nothing to pay or refund."}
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
