"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import { RefundStatusCard } from "@/components/payments";
import {
  Badge,
  Breadcrumbs,
  Button,
  ButtonLink,
  DownloadIcon,
  FlightRoute,
  Heading,
  HoldBanner,
  MetaText,
  useToast,
} from "@/components/ui";
import {
  getFlightETicketUrl,
  getMyFlightBooking,
  type CancelFlightBookingResponse,
  type FlightBookingItem,
} from "@/lib/api/flight-bookings";
import { formatCents, formatDuration } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { CancelFlightBookingDialog } from "./CancelFlightBookingDialog";
import {
  FlightBookingUnavailable,
  FlightBookingsSkeleton,
} from "./FlightBookingStates";
import { FlightTicket, hasIssuedFlightTicket } from "./FlightTicket";
import {
  bookingStatus,
  formatDateOnly,
  hasDeparted,
  holdSecondsLeft,
  isBeforeDeparture,
  isInfant,
  isNotFound,
  passengerTypeLabel,
  plural,
  referenceLabel,
  routeTitle,
  seatFor,
  segmentEndpoints,
  segmentLabel,
  statusTone,
} from "./flight-booking-helpers";

export type FlightBookingNotice = "seats-saved" | "flight-changed" | null;

const NOTICE_COPY: Record<Exclude<FlightBookingNotice, null>, string> = {
  "seats-saved": "Your seat choices are saved.",
  "flight-changed": "Your flight change is confirmed. Your e-ticket now shows the new flight.",
};

export interface FlightBookingDetailViewProps {
  bookingId: string;
  initialBooking: FlightBookingItem | null;
  refundIds: string[];
  notice: FlightBookingNotice;
}

type LoadState = "ready" | "loading" | "not-found" | "error";

function setRefundsInUrl(refundIds: string[]) {
  const url = new URL(window.location.href);
  url.searchParams.delete("refund");
  url.searchParams.delete("notice");
  for (const id of refundIds) {
    url.searchParams.append("refund", id);
  }
  window.history.replaceState(null, "", `${url.pathname}${url.search}`);
}

export function FlightBookingDetailView({
  bookingId,
  initialBooking,
  refundIds: initialRefundIds,
  notice,
}: FlightBookingDetailViewProps) {
  const { toast } = useToast();
  const [booking, setBooking] = useState<FlightBookingItem | null>(initialBooking);
  let initialLoadState: LoadState = "loading";
  if (initialBooking) {
    initialLoadState = "ready";
  }
  const [loadState, setLoadState] = useState<LoadState>(initialLoadState);
  const [reloadKey, setReloadKey] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [holdExpired, setHoldExpired] = useState(false);
  const [changeHoldExpired, setChangeHoldExpired] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [refundIds, setRefundIds] = useState<string[]>(initialRefundIds);
  const [refundError, setRefundError] = useState<string | null>(null);
  const statusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialBooking && reloadKey === 0) {
      return;
    }
    let active = true;
    getMyFlightBooking(bookingId)
      .then((result) => {
        if (!active) {
          return;
        }
        setBooking(result);
        setNow(Date.now());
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

  const retry = () => {
    setLoadState("loading");
    setReloadKey((key) => key + 1);
  };

  const onHoldExpire = useCallback(() => setHoldExpired(true), []);
  const onChangeHoldExpire = useCallback(() => setChangeHoldExpired(true), []);

  const handleCancelled = (result: CancelFlightBookingResponse) => {
    setBooking(result.booking);
    setRefundError(result.refundError);
    if (result.refund) {
      const next = [result.refund.id, ...refundIds.filter((id) => id !== result.refund?.id)];
      setRefundIds(next);
      setRefundsInUrl(next);
    }
    let cancelToastMessage = "Booking cancelled.";
    if (result.refundAmount > 0) {
      cancelToastMessage = `Booking cancelled. ${formatCents(result.refundAmount)} is on its way back to your card.`;
    }
    toast(cancelToastMessage);
    window.requestAnimationFrame(() => statusRef.current?.focus());
  };

  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="Flight booking">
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
              onRetry={retry}
            />
          );
        }

        const status = bookingStatus(booking);
        const pending = status === "Pending Payment";
        const confirmed = status === "Confirmed";
        const beforeDeparture = isBeforeDeparture(booking, now);
        const anyLegAhead = booking.segments.some((segment) => !hasDeparted(segment, now));
        const holdLeft = holdSecondsLeft(booking.holdExpiresAt, now);
        const holdGone = holdExpired || holdLeft === 0;
        const canPay = pending && !holdGone && holdLeft !== null;
        const canPickSeats = (confirmed || canPay) && anyLegAhead;
        const canChange = confirmed && anyLegAhead && !booking.pendingChange;
        const canCancel = confirmed && beforeDeparture;
        const change = booking.pendingChange;
        const changeSecondsLeft = holdSecondsLeft(change?.holdExpiresAt, now);
        const changeHoldActive = !changeHoldExpired && (changeSecondsLeft ?? 0) > 0;
        let changeActionLabel = "Restart change";
        if (changeHoldActive) {
          changeActionLabel = "Continue change";
        }
        const title = routeTitle(booking);
        const persistedRefunds = booking.refunds ?? [];
        const visibleRefundIds = [
          ...new Set([...refundIds, ...persistedRefunds.map((item) => item.id)]),
        ];
        const persistedById = new Map(persistedRefunds.map((item) => [item.id, item]));
        const refLabel = referenceLabel(booking);
        const outbound = booking.segments[0];
        let tripTypeLabel = "One way";
        if (booking.segments.length > 1) {
          tripTypeLabel = "Round trip";
        }
        let holdBannerState: "expired" | undefined = undefined;
        let holdBannerDescription =
          "Your seats are held while you pay. Your e-ticket is issued once Stripe confirms the payment.";
        let holdBannerAction = (
          <ButtonLink href={ROUTES.flightCheckout(booking.id)} variant="primary" size="sm">
            Complete payment
          </ButtonLink>
        );
        if (holdGone) {
          holdBannerState = "expired";
          holdBannerDescription =
            "The 10-minute seat hold has ended and the seats were released. Search again to rebook.";
          holdBannerAction = (
            <ButtonLink href={ROUTES.flights} variant="secondary" size="sm">
              Search flights
            </ButtonLink>
          );
        }

        return (
          <div className="app-container bookings-page fb-page">
            <Breadcrumbs
              items={[
                { label: "My bookings", href: ROUTES.bookings },
                { label: "My flights", href: ROUTES.myFlightBookings },
                { label: refLabel },
              ]}
            />

            <header className="flight-detail-header">
              <div className="flight-detail-title-group">
                <p className="booking-ref m-0">{refLabel}</p>
                <Heading as="h1">{title}</Heading>
                {outbound && (
                  <p className="booking-card-subtitle">
                    {outbound.airlineName} ·{" "}
                    {tripTypeLabel} ·{" "}
                    {outbound.cabinName} ·{" "}
                    {plural(booking.passengers.length, "passenger", "passengers")}
                  </p>
                )}
              </div>
              <Badge tone={statusTone(status)} dot>
                {status}
              </Badge>
            </header>

            {notice && (
              <p className="fb-notice" role="status">
                {NOTICE_COPY[notice]}
              </p>
            )}

            {pending && (
              <HoldBanner
                live={canPay}
                remainingSeconds={holdLeft ?? 0}
                state={holdBannerState}
                onExpire={onHoldExpire}
                description={holdBannerDescription}
                action={holdBannerAction}
              />
            )}

            {change && confirmed && (
              <HoldBanner
                live={changeHoldActive}
                remainingSeconds={changeSecondsLeft ?? 0}
                onExpire={onChangeHoldExpire}
                description={`A change to your ${segmentLabel(change.segmentIndex).toLowerCase()} flight is waiting for ${formatCents(change.amountDue)}. Your current flight stays booked until it's paid; the new seats are released when the timer ends.`}
                action={
                  <ButtonLink
                    href={ROUTES.flightBookingChange(booking.id)}
                    variant="secondary"
                    size="sm"
                  >
                    {changeActionLabel}
                  </ButtonLink>
                }
              />
            )}

            <div ref={statusRef} tabIndex={-1} className="fb-refunds" aria-live="polite">
              {refundError && (
                <div className="booking-refund-box" data-tone="error" role="alert">
                  <p className="m-0 font-medium text-text-primary">
                    Booking cancelled — the refund needs attention
                  </p>
                  <p className="m-0 text-sm text-text-secondary">{refundError}</p>
                </div>
              )}
              {status === "Cancelled" && visibleRefundIds.length === 0 && !refundError && (
                <div className="booking-refund-box" role="status">
                  <p className="m-0 font-medium text-text-primary">This booking is cancelled</p>
                  <p className="m-0 text-sm text-text-secondary">
                    Its seats were released. No refund applied under the airline&apos;s cancellation policy.
                  </p>
                </div>
              )}
              {visibleRefundIds.map((id) => {
                const persisted = persistedById.get(id);
                let refundCard: ReactNode;
                if (persisted && persisted.status !== "Pending") {
                  refundCard = <RefundStatusCard refund={persisted} />;
                } else {
                  refundCard = <RefundStatusCard refundId={id} />;
                }
                return (
                  <div key={id}>
                    {refundCard}
                    <Link href={ROUTES.refundDetail(id)} className="booking-inline-link">View refund details</Link>
                  </div>
                );
              })}
            </div>

            <div className="flight-detail-grid">
              <div className="flight-detail-main">
                <section className="booking-dossier-card" aria-labelledby="itinerary-heading">
                  <h2 id="itinerary-heading" className="booking-dossier-heading">
                    Flights
                  </h2>
                  <ol className="flight-segment-list">
                    {booking.segments.map((segment, index) => {
                      const key = `${segment.flightId}-${index}`;
                      let infantFareNote = "";
                      if (segment.infants > 0) {
                        infantFareNote = ` + ${plural(segment.infants, "infant", "infants")} × ${formatCents(segment.infantPrice)}`;
                      }
                      const fareNote = (
                        <p className="fb-leg-fare-note">
                          {plural(segment.seatedPassengers, "seat", "seats")} ×{" "}
                          {formatCents(segment.seatPrice)}
                          {infantFareNote}
                        </p>
                      );
                      if (hasIssuedFlightTicket(status)) {
                        return (
                          <li key={key} className="flight-segment-item">
                            <FlightTicket
                              segment={segment}
                              segmentIndex={index}
                              reference={booking.reference}
                            />
                            {fareNote}
                          </li>
                        );
                      }
                      const ends = segmentEndpoints(segment);
                      return (
                        <li key={key} className="flight-segment-item">
                          <div className="flight-segment-top">
                            <div className="flight-segment-meta">
                              <span className="font-medium text-text-primary">
                                {segmentLabel(index)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{ends.dateLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {segment.airlineName} {segment.flightNumber}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{segment.cabinName}</span>
                            </div>
                            <MetaText tabular>{formatCents(segment.fare)}</MetaText>
                          </div>
                          <FlightRoute
                            departure={ends.departure}
                            arrival={ends.arrival}
                            duration={formatDuration(
                              segment.departure.timestamp,
                              segment.arrival.timestamp,
                            )}
                            stopsLabel="Direct"
                          />
                          {fareNote}
                        </li>
                      );
                    })}
                  </ol>
                </section>

                <section className="booking-dossier-card" aria-labelledby="passengers-heading">
                  <div className="fb-section-head">
                    <h2 id="passengers-heading" className="booking-dossier-heading">
                      Passengers &amp; seats
                    </h2>
                    {canPickSeats && (
                      <Link
                        href={ROUTES.flightBookingSeats(booking.id)}
                        className="booking-inline-link"
                      >
                        Select or change seats
                      </Link>
                    )}
                  </div>
                  <div className="fb-table-wrap">
                    <table className="fb-passenger-table">
                      <caption className="visually-hidden">
                        Passengers, travel documents, extra bags and seats
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">Passenger</th>
                          <th scope="col">Date of birth</th>
                          <th scope="col">Passport / ID</th>
                          <th scope="col" className="fb-num">
                            Extra bags
                          </th>
                          {booking.segments.map((_, index) => {
                            let seatColumnHeader = "Seat";
                            if (booking.segments.length > 1) {
                              seatColumnHeader = `${segmentLabel(index)} seat`;
                            }
                            return (
                              <th scope="col" key={index}>
                                {seatColumnHeader}
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody>
                        {booking.passengers.map((passenger, pIndex) => {
                          const bagKg = passenger.extraBagWeights.reduce((sum, w) => sum + w, 0);
                          let extraBagsLabel: ReactNode = "—";
                          if (passenger.extraBagWeights.length > 0) {
                            extraBagsLabel = (
                              <span className="fb-bag-tag">
                                {passenger.extraBagWeights.length} · {bagKg} kg
                              </span>
                            );
                          }
                          return (
                            <tr key={`${passenger.passportNumber}-${pIndex}`}>
                              <th scope="row">
                                <span className="flight-passenger-name">{passenger.fullName}</span>
                                <span className="flight-passenger-meta">
                                  {passengerTypeLabel(passenger.type)}
                                </span>
                              </th>
                              <td className="fb-num">{formatDateOnly(passenger.dateOfBirth)}</td>
                              <td className="fb-mono">{passenger.passportNumber}</td>
                              <td className="fb-num">
                                {extraBagsLabel}
                              </td>
                              {booking.segments.map((_, sIndex) => {
                                let seatCell = (
                                  <span className="flight-passenger-meta">Unassigned</span>
                                );
                                const assignedSeat = seatFor(passenger, sIndex);
                                if (isInfant(passenger)) {
                                  seatCell = (
                                    <span className="flight-passenger-meta">Lap infant</span>
                                  );
                                } else if (assignedSeat) {
                                  seatCell = (
                                    <span className="flight-seat-chip">{assignedSeat}</span>
                                  );
                                }
                                return <td key={sIndex}>{seatCell}</td>;
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>

                {canCancel && (
                  <section className="booking-dossier-card" aria-labelledby="cancel-heading">
                    <h2 id="cancel-heading" className="booking-dossier-heading">
                      Cancel booking
                    </h2>
                    <p className="booking-cancel-copy">
                      You&apos;ll see the exact refund under the airline&apos;s
                      cancellation policy before anything is cancelled.
                    </p>
                    <div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setCancelOpen(true)}
                      >
                        Cancel booking
                      </Button>
                    </div>
                    <CancelFlightBookingDialog
                      open={cancelOpen}
                      onOpenChange={setCancelOpen}
                      bookingId={booking.id}
                      routeLabel={title}
                      onCancelled={handleCancelled}
                    />
                  </section>
                )}
              </div>

              <aside className="flight-detail-rail" aria-label="Fare summary and actions">
                <section
                  className="booking-dossier-card receipt-paper"
                  aria-labelledby="fare-heading"
                >
                  <h2 id="fare-heading" className="booking-dossier-heading">
                    Fare summary
                  </h2>
                  <dl className="booking-fare-list receipt-ledger">
                    <div className="booking-fare-row">
                      <dt>Base fare ({plural(booking.segments.length, "flight", "flights")})</dt>
                      <dd>{formatCents(booking.fareTotal)}</dd>
                    </div>
                    <div className="booking-fare-row">
                      <dt>Extra baggage</dt>
                      <dd>{formatCents(booking.baggageFee)}</dd>
                    </div>
                  </dl>
                  <p className="booking-fare-total receipt-total">
                    <span>Total (USD)</span>
                    <span className="booking-fare-total-amount">{formatCents(booking.total)}</span>
                  </p>

                  <div className="booking-rail-actions receipt-actions">
                    {confirmed && (
                      <ButtonLink
                        href={getFlightETicketUrl(booking.id)}
                        variant="primary"
                        size="sm"
                        download
                        prefetch={false}
                      >
                        <DownloadIcon size={14} aria-hidden="true" />
                        Download e-ticket (PDF)
                      </ButtonLink>
                    )}
                    {canPay && (
                      <ButtonLink href={ROUTES.flightCheckout(booking.id)} variant="primary" size="sm">
                        Complete payment
                      </ButtonLink>
                    )}
                    {canPickSeats && (
                      <ButtonLink
                        href={ROUTES.flightBookingSeats(booking.id)}
                        variant="secondary"
                        size="sm"
                      >
                        Select / change seats
                      </ButtonLink>
                    )}
                    {canChange && (
                      <ButtonLink
                        href={ROUTES.flightBookingChange(booking.id)}
                        variant="secondary"
                        size="sm"
                      >
                        Change flight or date
                      </ButtonLink>
                    )}
                  </div>
                </section>
              </aside>
            </div>

            <nav className="booking-detail-footer-nav" aria-label="Booking navigation">
              <Link href={ROUTES.myFlightBookings} className="booking-inline-link">
                Back to my flights
              </Link>
            </nav>
          </div>
        );
      }}
    </AuthenticatedShell>
  );
}
