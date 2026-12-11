"use client";

import { HotelStayCard } from "./HotelStayCard";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Badge,
  Breadcrumbs,
  Button,
  ButtonLink,
  EmptyState,
  HoldBanner,
  useToast,
} from "@/components/ui";
import {
  ApiError,
  getHotelDetails,
  getMyHotelBooking,
  retryHotelCancellationRefund,
  type CancelHotelBookingResponse,
  type HotelReservationDetail,
} from "@/lib/api";
import { formatCents, formatShortDateUtc } from "@/lib/format";
import {
  canCancel,
  canReview,
  formatDateTime,
  guestsLabel,
  holdSecondsLeft,
  isStatus,
  paymentStatusLabel,
  roomGuestsLabel,
  roomLabel,
  statusDisplay,
} from "@/lib/hotels/reservations";
import { ROUTES } from "@/lib/routes";
import { CancelReservationDialog } from "./CancelReservationDialog";
import { RefundStatusPanel, type RefundPanelStatus } from "./RefundStatusPanel";
import { ReservationReview } from "./ReservationReview";
import { ReservationsSkeleton } from "./ReservationsSkeleton";

export interface HotelPolicySnapshot {
  checkInTime: string | null;
  checkOutTime: string | null;
}

export interface HotelReservationDetailViewProps {
  bookingId: string;
  initialBooking: HotelReservationDetail | null;
  initialPolicies: HotelPolicySnapshot | null;
}

type LoadState = "ready" | "loading" | "not-found" | "error";

interface ReservationRefundSummary {
  status: RefundPanelStatus;
  amount: number;
  percent?: number;
  createdAt?: string | null;
}

export function HotelReservationDetailView({ bookingId, initialBooking, initialPolicies }: HotelReservationDetailViewProps) {
  const { toast } = useToast();
  let initialLoadState: LoadState;
  if (initialBooking) {
    initialLoadState = "ready";
  } else {
    initialLoadState = "loading";
  }
  const [booking, setBooking] = useState<HotelReservationDetail | null>(initialBooking);
  const [loadState, setLoadState] = useState<LoadState>(initialLoadState);
  const [policies, setPolicies] = useState<HotelPolicySnapshot | null>(initialPolicies);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelResult, setCancelResult] = useState<CancelHotelBookingResponse["refund"] | null>(null);
  const [retryingRefund, setRetryingRefund] = useState(false);
  const [refundRetryError, setRefundRetryError] = useState(false);
  const [holdExpired, setHoldExpired] = useState(false);
  const [holdSeconds] = useState(() => holdSecondsLeft(initialBooking?.holdExpiresAt));

  useEffect(() => {
    if (initialBooking) {
      return;
    }
    let active = true;
    getMyHotelBooking(bookingId)
      .then((result) => {
        if (!active) {
          return;
        }
        setBooking(result);
        setLoadState("ready");
      })
      .catch((err: unknown) => {
        if (!active) {
          return;
        }
        if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
          setLoadState("not-found");
        } else {
          setLoadState("error");
        }
      });
    return () => {
      active = false;
    };
  }, [bookingId, initialBooking]);

  const hotelId = booking?.hotel?.id ?? null;
  useEffect(() => {
    if (policies || !hotelId) {
      return;
    }
    let active = true;
    getHotelDetails(hotelId)
      .then((hotel) => {
        if (active) {
          setPolicies({
            checkInTime: hotel.checkInTime,
            checkOutTime: hotel.checkOutTime,
          });
        }
      })
      .catch(() => {
        // Times are optional; cancellation uses its own booking-specific quote.
      });
    return () => {
      active = false;
    };
  }, [hotelId, policies]);

  const refundRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (cancelResult) {
      refundRef.current?.focus();
    }
  }, [cancelResult]);

  const handleCancelled = (result: CancelHotelBookingResponse) => {
    setCancelResult(result.refund);
    setBooking((prev) => {
      if (prev) {
        return { ...prev, status: result.status };
      }
      return prev;
    });
    toast("Your reservation was cancelled.");
  };

  const retryRefund = async () => {
    if (retryingRefund) return;
    setRetryingRefund(true);
    setRefundRetryError(false);
    try {
      setCancelResult(await retryHotelCancellationRefund(bookingId));
    } catch {
      setRefundRetryError(true);
    } finally {
      setRetryingRefund(false);
    }
  };

  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="Hotel reservation">
      {() => {
        if (loadState === "loading" || (!booking && loadState === "ready")) {
          return <ReservationsSkeleton rows={2} />;
        }
        if (loadState === "not-found" || !booking) {
          let emptyTitle: string;
          let emptyDescription: string;
          if (loadState === "error") {
            emptyTitle = "Reservation unavailable";
            emptyDescription = "We couldn't load this reservation. Please try again in a moment.";
          } else {
            emptyTitle = "Reservation not found";
            emptyDescription = "It may have been removed, or it belongs to another account.";
          }
          return (
            <div className="app-container hotel-bookings-page">
              <EmptyState
                className="hotel-results-empty"
                title={emptyTitle}
                description={emptyDescription}
                action={
                  <ButtonLink href={ROUTES.hotelBookings} variant="secondary" size="sm">
                    All hotel reservations
                  </ButtonLink>
                }
              />
            </div>
          );
        }

        const status = statusDisplay(booking.status);
        const pending = isStatus(booking.status, "Pending Payment");
        const booked = isStatus(booking.status, "Confirmed") || isStatus(booking.status, "Completed");
        const hotelName = booking.hotel?.name ?? "Hotel no longer listed";
        const refundSummary = cancelResult ?? booking.cancellationRefund;
        const refundRecord = booking.refund;
        const refund: { id: string | null; status: RefundPanelStatus; amount: number; percent?: number; createdAt?: string | null } | null =
          refundSummary
            ? {
                id: refundSummary.id,
                status: refundSummary.status,
                amount: refundSummary.amount,
                percent: refundSummary.percent,
                createdAt: refundRecord?.createdAt,
              }
            : refundRecord
              ? { id: refundRecord.id, status: refundRecord.status, amount: refundRecord.amount, createdAt: refundRecord.createdAt }
              : null;

        let hotelHeading: ReactNode;
        if (booking.hotel) {
          hotelHeading = <Link href={ROUTES.hotel(booking.hotel.id)}>{hotelName}</Link>;
        } else {
          hotelHeading = hotelName;
        }

        let paymentLabel: string;
        if (booking.payment) {
          paymentLabel = paymentStatusLabel(booking.payment.status);
        } else if (pending) {
          paymentLabel = "Not paid yet";
        } else {
          paymentLabel = "—";
        }

        let policiesAcceptedLabel: string;
        if (booking.policiesAcceptedAt) {
          policiesAcceptedLabel = formatDateTime(booking.policiesAcceptedAt);
        } else {
          policiesAcceptedLabel = "Not yet";
        }

        let cancelRoomScopeLabel: string;
        if (booking.rooms.length === 1) {
          cancelRoomScopeLabel = "of it";
        } else {
          cancelRoomScopeLabel = `${booking.rooms.length} rooms`;
        }

        return (
          <div className="app-container hotel-bookings-page">
            <Breadcrumbs
              items={[
                { label: "My bookings", href: ROUTES.bookings },
                { label: "Hotel reservations", href: ROUTES.hotelBookings },
                { label: `Ref. ${booking.reference}` },
              ]}
            />

            <header className="hotel-detail-header">
              <div>
                <p className="hotel-reservation-ref">
                  Ref. <span className="hotel-ref-code">{booking.reference}</span>
                </p>
                <h1 className="hotel-profile-name">{hotelHeading}</h1>
              </div>
              <Badge tone={status.tone} dot>
                {status.label}
              </Badge>
            </header>

            {pending && (
              <PendingPaymentBanner
                bookingId={booking.id}
                hotelId={booking.hotel?.id ?? null}
                seconds={holdSeconds}
                expired={holdExpired}
                onExpire={() => setHoldExpired(true)}
              />
            )}

            <div className="hotel-detail-grid">
              <section className="hotel-detail-card" aria-labelledby="stay-heading">
                <h2 id="stay-heading" className="hotel-section-title">
                  Your stay
                </h2>
                {booked && (
                  <HotelStayCard
                    reservation={booking}
                    checkInTime={policies?.checkInTime}
                    checkOutTime={policies?.checkOutTime}
                    showHotelName={false}
                  />
                )}
                <dl className="hotel-detail-facts">
                  {!booked && (
                    <>
                      <div>
                        <dt>Check-in</dt>
                        <dd>
                          {formatShortDateUtc(booking.checkIn)}
                          {policies?.checkInTime && <span className="hotel-detail-time"> · from {policies.checkInTime}</span>}
                        </dd>
                      </div>
                      <div>
                        <dt>Check-out</dt>
                        <dd>
                          {formatShortDateUtc(booking.checkOut)}
                          {policies?.checkOutTime && <span className="hotel-detail-time"> · by {policies.checkOutTime}</span>}
                        </dd>
                      </div>
                    </>
                  )}
                  <div>
                    <dt>Nights</dt>
                    <dd>{booking.nights}</dd>
                  </div>
                  <div>
                    <dt>Guests</dt>
                    <dd>{guestsLabel(booking.guests)}</dd>
                  </div>
                </dl>

                <h3 className="hotel-section-label">Rooms</h3>
                <ul className="hotel-detail-rooms">
                  {booking.rooms.map((room, index) => (
                    <li key={room.roomId}>
                      <span>
                        <span className="hotel-detail-room-name">{roomLabel(room, index)}</span>
                        <span className="hotel-detail-room-guests">{roomGuestsLabel(room)}</span>
                      </span>
                      {typeof room.price === "number" && (
                        <span className="hotel-summary-amount">{formatCents(room.price)}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>

              <section className="hotel-detail-card receipt-paper" aria-labelledby="payment-heading">
                <h2 id="payment-heading" className="hotel-section-title">
                  Payment
                </h2>
                <dl className="hotel-detail-facts receipt-ledger">
                  <div>
                    <dt>Payment</dt>
                    <dd>{paymentLabel}</dd>
                  </div>
                  {booking.payment?.lastError && (
                    <div>
                      <dt>Last attempt</dt>
                      <dd>{booking.payment.lastError}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Policies accepted</dt>
                    <dd>{policiesAcceptedLabel}</dd>
                  </div>
                </dl>
                <p className="hotel-summary-total receipt-total">
                  <span>Total</span>
                  <span className="hotel-summary-total-amount">{formatCents(booking.total)}</span>
                </p>
              </section>
            </div>

            {refund && (
              <div ref={refundRef} tabIndex={-1}>
                <RefundStatusPanel
                  status={refund.status}
                  amount={refund.amount}
                  percent={refund.percent}
                  createdAt={refund.createdAt}
                  notInitiated={refund.amount > 0 && !refund.id}
                />
                {refund.id ? (
                  <ButtonLink href={ROUTES.refundDetail(refund.id)} variant="secondary" size="sm">
                    View refund details
                  </ButtonLink>
                ) : refund.amount > 0 ? (
                  <Button variant="secondary" size="sm" status={retryingRefund ? "pending" : "idle"}
                    pendingLabel="Checking refund…" onClick={() => void retryRefund()}>
                    Try refund again
                  </Button>
                ) : null}
                {refundRetryError && (
                  <p className="hotel-banner hotel-banner-error" role="alert">
                    We couldn’t retry the refund. Please try again later.
                  </p>
                )}
              </div>
            )}

            {canCancel(booking) && (
              <section className="hotel-detail-card hotel-cancel-card" aria-labelledby="cancel-heading">
                <h2 id="cancel-heading" className="hotel-section-title">
                  Cancel reservation
                </h2>
                <p className="hotel-dialog-copy">
                  Cancelling cancels the whole reservation, all {cancelRoomScopeLabel}. You&apos;ll see the refund under
                  the hotel&apos;s policy before you confirm.
                </p>
                <Button type="button" variant="secondary" size="sm" onClick={() => setCancelOpen(true)}>
                  Cancel reservation
                </Button>
                <CancelReservationDialog
                  open={cancelOpen}
                  onOpenChange={setCancelOpen}
                  bookingId={booking.id}
                  hotelName={hotelName}
                  checkIn={booking.checkIn}
                  total={booking.total ?? 0}
                  onCancelled={handleCancelled}
                />
              </section>
            )}

            {canReview(booking) && (
              <ReservationReview
                bookingId={booking.id}
                review={booking.review}
                onChange={(review) =>
                  setBooking((prev) => {
                    if (prev) {
                      return { ...prev, review };
                    }
                    return prev;
                  })
                }
              />
            )}

            <nav className="hotel-detail-next" aria-label="More">
              <Link href={ROUTES.bookings} className="hotel-text-link">
                All my bookings
              </Link>
            </nav>
          </div>
        );
      }}
    </AuthenticatedShell>
  );
}

interface PendingPaymentBannerProps {
  bookingId: string;
  hotelId: string | null;
  seconds: number | null;
  expired: boolean;
  onExpire: () => void;
}

function PendingPaymentBanner({ bookingId, hotelId, seconds, expired, onExpire }: PendingPaymentBannerProps) {
  let recheck: ReactNode;
  if (hotelId) {
    recheck = (
      <ButtonLink href={ROUTES.hotel(hotelId)} variant="secondary" size="sm">
        Re-check room availability
      </ButtonLink>
    );
  } else {
    recheck = null;
  }
  const pay = (
    <ButtonLink href={ROUTES.hotelBookingPay(bookingId)} variant="primary" size="sm">
      Complete payment
    </ButtonLink>
  );

  if (seconds === null) {
    return (
      <div className="hotel-banner" role="status">
        <p className="hotel-banner-copy">
          Your rooms are held for 10 minutes from when you reserved them. Complete payment to confirm the stay.
        </p>
        {pay}
      </div>
    );
  }

  let holdState: "expired" | undefined;
  let holdDescription: string;
  let holdAction: ReactNode;
  if (expired || seconds === 0) {
    holdState = "expired";
    holdDescription = "The hold has ended and the rooms were released. Check whether they're still free.";
    holdAction = recheck;
  } else {
    holdState = undefined;
    holdDescription = "Your rooms are held while you pay. Complete payment to confirm the stay.";
    holdAction = pay;
  }

  return (
    <HoldBanner
      live
      remainingSeconds={seconds}
      state={holdState}
      onExpire={onExpire}
      description={holdDescription}
      action={holdAction}
    />
  );
}
