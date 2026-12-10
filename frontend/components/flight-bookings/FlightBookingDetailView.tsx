"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Badge,
  Breadcrumbs,
  Button,
  ButtonLink,
  DownloadIcon,
  EmptyState,
  FlightRoute,
  Heading,
  HoldBanner,
  MetaText,
  useToast,
  type BadgeTone,
} from "@/components/ui";
import {
  ApiError,
  getFlightETicketUrl,
  getMyFlightBooking,
  normalizeBookingStatus,
  type BookingStatus,
  type CancelFlightBookingResponse,
  type FlightBookingItem,
} from "@/lib/api";
import {
  formatCents,
  formatDuration,
  formatShortDateUtc,
  parseLocalTime,
} from "@/lib/format";
import { holdSecondsLeft, plural } from "@/lib/hotels/reservations";
import { ROUTES } from "@/lib/routes";
import { BookingsSkeleton } from "../BookingsSkeleton";
import { CancelFlightBookingDialog } from "./CancelFlightBookingDialog";

export interface FlightBookingDetailViewProps {
  bookingId: string;
  initialBooking: FlightBookingItem | null;
}

type LoadState = "ready" | "loading" | "not-found" | "error";

function statusTone(status: BookingStatus): BadgeTone {
  switch (status) {
    case "Confirmed":
      return "success";
    case "Pending Payment":
      return "warning";
    case "Cancelled":
    case "Expired":
      return "error";
    default:
      return "accent";
  }
}

function formatPassengerType(raw: string): string {
  if (!raw) return "Passenger";
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

function isBeforeDeparture(booking: FlightBookingItem): boolean {
  const firstDeparture = booking.segments[0]?.departure.timestamp;
  if (!firstDeparture) return false;
  const depMs = Date.parse(firstDeparture);
  return !Number.isNaN(depMs) && depMs > Date.now();
}

/**
 * Flight booking detail dossier (FLT-23, FLT-25, FLT-26, PAY-03).
 */
export function FlightBookingDetailView({
  bookingId,
  initialBooking,
}: FlightBookingDetailViewProps) {
  const { toast } = useToast();
  const [booking, setBooking] = useState<FlightBookingItem | null>(initialBooking);
  const [loadState, setLoadState] = useState<LoadState>(
    initialBooking ? "ready" : "loading",
  );
  const [holdSeconds, setHoldSeconds] = useState<number | null>(() =>
    holdSecondsLeft(initialBooking?.holdExpiresAt),
  );
  const [holdExpired, setHoldExpired] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelResult, setCancelResult] =
    useState<CancelFlightBookingResponse | null>(null);

  const refundRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialBooking) return;
    let active = true;
    getMyFlightBooking(bookingId)
      .then((res) => {
        if (!active) return;
        setBooking(res);
        setHoldSeconds(holdSecondsLeft(res.holdExpiresAt));
        setLoadState("ready");
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadState(
          err instanceof ApiError && (err.status === 404 || err.status === 400)
            ? "not-found"
            : "error",
        );
      });
    return () => {
      active = false;
    };
  }, [bookingId, initialBooking]);

  useEffect(() => {
    if (cancelResult) refundRef.current?.focus();
  }, [cancelResult]);

  const handleCancelled = (result: CancelFlightBookingResponse) => {
    setCancelResult(result);
    setBooking(result.booking);
    toast("Your flight booking was cancelled.");
  };

  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="Flight booking">
      {() => {
        if (loadState === "loading" || (!booking && loadState === "ready")) {
          return <BookingsSkeleton rows={2} />;
        }

        if (loadState === "not-found" || !booking) {
          return (
            <div className="app-container bookings-page">
              <EmptyState
                title={
                  loadState === "error"
                    ? "Booking unavailable"
                    : "Booking not found"
                }
                description={
                  loadState === "error"
                    ? "We couldn't load this flight booking. Please try again shortly."
                    : "This booking may have been removed, or it belongs to another account."
                }
                action={
                  <ButtonLink
                    href={ROUTES.bookings}
                    variant="secondary"
                    size="sm"
                  >
                    Back to my bookings
                  </ButtonLink>
                }
              />
            </div>
          );
        }

        const status = normalizeBookingStatus(booking.status) ?? "Confirmed";
        const pending = status === "Pending Payment";
        const confirmed = status === "Confirmed";
        const canCancelBooking = confirmed && isBeforeDeparture(booking);

        const outbound = booking.segments[0];
        const returnLeg = booking.segments[1];
        const routeTitle = outbound
          ? `${outbound.departure.iataCode} ${returnLeg ? "↔" : "→"} ${outbound.arrival.iataCode}`
          : "Flight booking";
        const refLabel = booking.reference
          ? `Ref. ${booking.reference}`
          : "Pending confirmation";

        const isHoldGone = holdExpired || holdSeconds === 0;

        return (
          <div className="app-container bookings-page">
            <Breadcrumbs
              items={[
                { label: "My bookings", href: ROUTES.bookings },
                { label: refLabel },
              ]}
            />

            <header className="flight-detail-header">
              <div className="flight-detail-title-group">
                <p className="booking-ref m-0">{refLabel}</p>
                <Heading as="h1">{routeTitle}</Heading>
                {outbound && (
                  <p className="booking-card-subtitle">
                    {outbound.airlineName} ·{" "}
                    {returnLeg ? "Round trip" : "One way"} · {outbound.cabinName}{" "}
                    · {plural(booking.passengers.length, "passenger", "passengers")}
                  </p>
                )}
              </div>

              <Badge tone={statusTone(status)} dot>
                {status}
              </Badge>
            </header>

            {pending && (
              <HoldBanner
                live={holdSeconds !== null && !isHoldGone}
                remainingSeconds={holdSeconds ?? 0}
                state={isHoldGone ? "expired" : undefined}
                onExpire={() => setHoldExpired(true)}
                description={
                  isHoldGone
                    ? "Your 10-minute seat hold has ended and the seats were released."
                    : "Your seats are held while you finish payment. Complete payment to issue your e-ticket."
                }
                action={
                  isHoldGone ? (
                    <ButtonLink
                      href={ROUTES.flights}
                      variant="secondary"
                      size="sm"
                    >
                      Search flights
                    </ButtonLink>
                  ) : (
                    <ButtonLink
                      href={ROUTES.paymentCheckout("flight", booking.id)}
                      variant="primary"
                      size="sm"
                    >
                      Complete payment
                    </ButtonLink>
                  )
                }
              />
            )}

            {cancelResult && (
              <div
                ref={refundRef}
                tabIndex={-1}
                className="booking-refund-box"
                data-tone={
                  cancelResult.refundError
                    ? "error"
                    : cancelResult.refundAmount > 0
                      ? "success"
                      : undefined
                }
                role="status"
              >
                <p className="m-0 font-medium text-text-primary">
                  {cancelResult.refundError
                    ? "Booking cancelled — refund requires attention"
                    : cancelResult.refundAmount > 0
                      ? `Refund of ${formatCents(cancelResult.refundAmount)} (${cancelResult.refundPercentage}%) initiated`
                      : "Booking cancelled — non-refundable fare"}
                </p>
                <p className="m-0 text-sm text-text-secondary">
                  {cancelResult.refundError
                    ? cancelResult.refundError
                    : cancelResult.refundAmount > 0
                      ? "Your seats have been released and your refund has been submitted to your original payment method."
                      : "Your seats have been released under the airline's cancellation policy."}
                </p>
                {cancelResult.refund?.id && (
                  <Link
                    href={`/payments/refunds/${encodeURIComponent(cancelResult.refund.id)}`}
                    className="booking-inline-link"
                  >
                    Track refund status
                  </Link>
                )}
              </div>
            )}

            <div className="flight-detail-grid">
              <div className="flight-detail-main">
                {/* Flight segments */}
                <section
                  className="booking-dossier-card"
                  aria-labelledby="itinerary-heading"
                >
                  <h2 id="itinerary-heading" className="booking-dossier-heading">
                    Flight itinerary
                  </h2>

                  <ol className="flight-segment-list">
                    {booking.segments.map((segment, index) => {
                      const dep = parseLocalTime(segment.departure.localTime);
                      const arr = parseLocalTime(segment.arrival.localTime);
                      const dayOffset =
                        dep.date && arr.date && arr.date > dep.date
                          ? "+1"
                          : undefined;
                      const legLabel = index === 0 ? "Outbound" : "Return";

                      return (
                        <li
                          key={`${segment.flightId}-${index}`}
                          className="flight-segment-item"
                        >
                          <div className="flight-segment-top">
                            <div className="flight-segment-meta">
                              <span className="font-medium text-text-primary">
                                {legLabel}
                              </span>
                              <span>·</span>
                              <span>
                                {formatShortDateUtc(
                                  dep.date || segment.departure.timestamp,
                                )}
                              </span>
                              <span>·</span>
                              <span>
                                {segment.airlineName} {segment.flightNumber}
                              </span>
                              <span>·</span>
                              <span>{segment.cabinName}</span>
                            </div>

                            <MetaText tabular>
                              {formatCents(segment.fare)}
                            </MetaText>
                          </div>

                          <FlightRoute
                            departure={{
                              time: dep.time,
                              label: `${segment.departure.iataCode} · ${segment.departure.timeZone}`,
                            }}
                            arrival={{
                              time: arr.time,
                              label: `${segment.arrival.iataCode} · ${segment.arrival.timeZone}`,
                              dayOffset,
                            }}
                            duration={formatDuration(
                              segment.departure.timestamp,
                              segment.arrival.timestamp,
                            )}
                            stopsLabel={segment.flightNumber}
                          />

                          <div>
                            <Link
                              href={ROUTES.flightDetails(segment.flightId)}
                              className="booking-inline-link"
                            >
                              View flight details
                            </Link>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </section>

                {/* Passengers & seats */}
                <section
                  className="booking-dossier-card"
                  aria-labelledby="passengers-heading"
                >
                  <h2 id="passengers-heading" className="booking-dossier-heading">
                    Passengers &amp; seats
                  </h2>

                  <ul className="flight-passenger-list">
                    {booking.passengers.map((passenger, index) => {
                      const extraBagsTotalKg = passenger.extraBagWeights.reduce(
                        (sum, w) => sum + w,
                        0,
                      );
                      return (
                        <li
                          key={`${passenger.passportNumber}-${index}`}
                          className="flight-passenger-row"
                        >
                          <div className="grid gap-1">
                            <span className="flight-passenger-name">
                              {passenger.fullName}
                            </span>
                            <span className="flight-passenger-meta">
                              {formatPassengerType(passenger.type)} · Passport{" "}
                              {passenger.passportNumber}
                              {passenger.extraBagWeights.length > 0
                                ? ` · ${plural(passenger.extraBagWeights.length, "extra bag", "extra bags")} (${extraBagsTotalKg} kg)`
                                : ""}
                            </span>
                          </div>

                          <div className="flight-seat-list">
                            {passenger.seats.length > 0 ? (
                              passenger.seats.map((seat) => (
                                <span
                                  key={`${seat.segment}-${seat.seat}`}
                                  className="flight-seat-chip"
                                >
                                  {booking.segments.length > 1
                                    ? `${seat.segment === 0 ? "Out" : "Ret"} ${seat.seat}`
                                    : `Seat ${seat.seat}`}
                                </span>
                              ))
                            ) : (
                              <span className="flight-passenger-meta">
                                {passenger.type.toLowerCase() === "infant"
                                  ? "Lap infant"
                                  : "Seat unassigned"}
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>

                {/* Cancel booking */}
                {canCancelBooking && (
                  <section
                    className="booking-dossier-card"
                    aria-labelledby="cancel-flight-heading"
                  >
                    <h2
                      id="cancel-flight-heading"
                      className="booking-dossier-heading"
                    >
                      Cancel booking
                    </h2>
                    <p className="booking-cancel-copy">
                      Need to change your plans? You can review your exact
                      refund under the airline&apos;s cancellation policy before
                      confirming.
                    </p>
                    <div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setCancelOpen(true)}
                      >
                        Cancel flight booking
                      </Button>
                    </div>
                    <CancelFlightBookingDialog
                      open={cancelOpen}
                      onOpenChange={setCancelOpen}
                      bookingId={booking.id}
                      routeLabel={routeTitle}
                      onCancelled={handleCancelled}
                    />
                  </section>
                )}
              </div>

              {/* Sticky fare & actions rail */}
              <aside
                className="flight-detail-rail"
                aria-label="Fare summary and actions"
              >
                <section
                  className="booking-dossier-card booking-dossier-card--tinted"
                  aria-labelledby="fare-heading"
                >
                  <h2 id="fare-heading" className="booking-dossier-heading">
                    Fare summary
                  </h2>

                  <dl className="booking-fare-list">
                    <div className="booking-fare-row">
                      <dt>
                        Flight fare ({plural(booking.segments.length, "segment", "segments")})
                      </dt>
                      <dd>{formatCents(booking.fareTotal)}</dd>
                    </div>
                    <div className="booking-fare-row">
                      <dt>Extra baggage</dt>
                      <dd>{formatCents(booking.baggageFee)}</dd>
                    </div>
                  </dl>

                  <p className="booking-fare-total">
                    <span>Total</span>
                    <span className="booking-fare-total-amount">
                      {formatCents(booking.total)}
                    </span>
                  </p>

                  <div className="booking-rail-actions">
                    {confirmed && (
                      <ButtonLink
                        href={getFlightETicketUrl(booking.id)}
                        variant="primary"
                        size="sm"
                        download
                      >
                        <DownloadIcon size={14} aria-hidden="true" />
                        Download e-ticket (PDF)
                      </ButtonLink>
                    )}

                    {pending && !isHoldGone && (
                      <ButtonLink
                        href={ROUTES.paymentCheckout("flight", booking.id)}
                        variant="primary"
                        size="sm"
                      >
                        Complete payment
                      </ButtonLink>
                    )}

                    <ButtonLink
                      href={ROUTES.bookings}
                      variant="secondary"
                      size="sm"
                    >
                      All my bookings
                    </ButtonLink>
                  </div>
                </section>
              </aside>
            </div>

            <nav className="booking-detail-footer-nav" aria-label="Booking navigation">
              <Link href={ROUTES.bookings} className="booking-inline-link">
                Back to all bookings
              </Link>
            </nav>
          </div>
        );
      }}
    </AuthenticatedShell>
  );
}
