"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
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
  type CancelHotelBookingResponse,
  type HotelDetailsCancellationTier,
  type HotelReservationDetail,
} from "@/lib/api";
import { formatCents, formatShortDateUtc } from "@/lib/format";
import { hotelCheckoutHref } from "@/lib/hotels/booking";
import {
  canCancel,
  canReview,
  formatDateTime,
  guestsLabel,
  holdSecondsLeft,
  isStatus,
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
  cancellationTiers: HotelDetailsCancellationTier[];
}

export interface HotelReservationDetailViewProps {
  bookingId: string;
  /** Server-rendered reservation; null when the server couldn't load it. */
  initialBooking: HotelReservationDetail | null;
  initialPolicies: HotelPolicySnapshot | null;
}

type LoadState = "ready" | "loading" | "not-found" | "error";

const PAYMENT_LABELS: Record<string, string> = {
  succeeded: "Paid",
  processing: "Processing",
  requires_payment_method: "Awaiting payment",
  requires_confirmation: "Awaiting confirmation",
  requires_action: "Awaiting authentication",
  canceled: "Cancelled",
};

/**
 * One hotel reservation (HTL-20): breakdown, pending-payment recovery,
 * whole-reservation cancellation with a refund preview (HTL-21, PAY-03), and
 * the review for completed stays (HTL-23).
 */
export function HotelReservationDetailView({ bookingId, initialBooking, initialPolicies }: HotelReservationDetailViewProps) {
  const { toast } = useToast();
  const [booking, setBooking] = useState<HotelReservationDetail | null>(initialBooking);
  const [loadState, setLoadState] = useState<LoadState>(initialBooking ? "ready" : "loading");
  const [policies, setPolicies] = useState<HotelPolicySnapshot | null>(initialPolicies);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelResult, setCancelResult] = useState<CancelHotelBookingResponse["refund"] | null>(null);
  const [holdExpired, setHoldExpired] = useState(false);
  const [holdSeconds] = useState(() => holdSecondsLeft(initialBooking?.holdExpiresAt));

  // The server couldn't load the reservation (e.g. expired access token): load it here.
  useEffect(() => {
    if (initialBooking) return;
    let active = true;
    getMyHotelBooking(bookingId)
      .then((result) => {
        if (!active) return;
        setBooking(result);
        setLoadState("ready");
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadState(err instanceof ApiError && (err.status === 404 || err.status === 400) ? "not-found" : "error");
      });
    return () => {
      active = false;
    };
  }, [bookingId, initialBooking]);

  // Policies (times, tiers) come from the hotel; fetch them if the server didn't.
  const hotelId = booking?.hotel?.id ?? null;
  useEffect(() => {
    if (policies || !hotelId) return;
    let active = true;
    getHotelDetails(hotelId)
      .then((hotel) => {
        if (active) {
          setPolicies({
            checkInTime: hotel.checkInTime,
            checkOutTime: hotel.checkOutTime,
            cancellationTiers: hotel.cancellationTiers,
          });
        }
      })
      .catch(() => {
        // Times show as "—" and the cancel dialog explains it can't preview.
      });
    return () => {
      active = false;
    };
  }, [hotelId, policies]);

  // GEN-16: cancelling removes the button that had focus, so move to the refund.
  const refundRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (cancelResult) refundRef.current?.focus();
  }, [cancelResult]);

  const handleCancelled = (result: CancelHotelBookingResponse) => {
    setCancelResult(result.refund);
    setBooking((prev) => (prev ? { ...prev, status: result.status } : prev));
    toast("Your reservation was cancelled.");
  };

  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="Hotel reservation">
      {() => {
        if (loadState === "loading" || (!booking && loadState === "ready")) return <ReservationsSkeleton rows={2} />;
        if (loadState === "not-found" || !booking) {
          return (
            <div className="app-container hotel-bookings-page">
              <EmptyState
                className="hotel-results-empty"
                title={loadState === "error" ? "Reservation unavailable" : "Reservation not found"}
                description={
                  loadState === "error"
                    ? "We couldn't load this reservation. Please try again in a moment."
                    : "It may have been removed, or it belongs to another account."
                }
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
        const hotelName = booking.hotel?.name ?? "Hotel no longer listed";
        const refund: { status: RefundPanelStatus; amount: number; percent?: number; createdAt?: string | null } | null =
          cancelResult
            ? { status: cancelResult.status, amount: cancelResult.amount, percent: cancelResult.percent }
            : booking.refund
              ? { status: booking.refund.status, amount: booking.refund.amount, createdAt: booking.refund.createdAt }
              : null;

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
                <h1 className="hotel-profile-name">
                  {booking.hotel ? <Link href={ROUTES.hotel(booking.hotel.id)}>{hotelName}</Link> : hotelName}
                </h1>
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
                <dl className="hotel-detail-facts">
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

              <section className="hotel-detail-card" aria-labelledby="payment-heading">
                <h2 id="payment-heading" className="hotel-section-title">
                  Payment
                </h2>
                <p className="hotel-summary-total">
                  <span>Total</span>
                  <span className="hotel-summary-total-amount">{formatCents(booking.total)}</span>
                </p>
                <dl className="hotel-detail-facts">
                  <div>
                    <dt>Payment</dt>
                    <dd>
                      {booking.payment
                        ? (PAYMENT_LABELS[booking.payment.status] ?? booking.payment.status)
                        : pending
                          ? "Not paid yet"
                          : "—"}
                    </dd>
                  </div>
                  {booking.payment?.lastError && (
                    <div>
                      <dt>Last attempt</dt>
                      <dd>{booking.payment.lastError}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Policies accepted</dt>
                    <dd>{booking.policiesAcceptedAt ? formatDateTime(booking.policiesAcceptedAt) : "Not yet"}</dd>
                  </div>
                </dl>
              </section>
            </div>

            {refund && (
              <div ref={refundRef} tabIndex={-1}>
                <RefundStatusPanel
                  status={refund.status}
                  amount={refund.amount}
                  percent={refund.percent}
                  createdAt={refund.createdAt}
                />
              </div>
            )}

            {canCancel(booking) && (
              <section className="hotel-detail-card hotel-cancel-card" aria-labelledby="cancel-heading">
                <h2 id="cancel-heading" className="hotel-section-title">
                  Cancel reservation
                </h2>
                <p className="hotel-dialog-copy">
                  Cancelling cancels the whole reservation, all {booking.rooms.length === 1 ? "of it" : `${booking.rooms.length} rooms`}.
                  You&apos;ll see the refund under the hotel&apos;s policy before you confirm.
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
                  tiers={policies?.cancellationTiers ?? null}
                  onCancelled={handleCancelled}
                />
              </section>
            )}

            {canReview(booking) && (
              <ReservationReview
                bookingId={booking.id}
                review={booking.review}
                onChange={(review) => setBooking((prev) => (prev ? { ...prev, review } : prev))}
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
  /** Seconds left when the page loaded, or null if the backend doesn't send holdExpiresAt. */
  seconds: number | null;
  expired: boolean;
  onExpire: () => void;
}

/** HTL-18: finish paying while the 10-minute hold lasts. */
function PendingPaymentBanner({ bookingId, hotelId, seconds, expired, onExpire }: PendingPaymentBannerProps) {
  const recheck = hotelId ? (
    <ButtonLink href={ROUTES.hotel(hotelId)} variant="secondary" size="sm">
      Re-check room availability
    </ButtonLink>
  ) : null;
  const pay = (
    <ButtonLink href={hotelCheckoutHref(bookingId)} variant="primary" size="sm">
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

  return (
    <HoldBanner
      live
      remainingSeconds={seconds}
      state={expired || seconds === 0 ? "expired" : undefined}
      onExpire={onExpire}
      description={
        expired || seconds === 0
          ? "The hold has ended and the rooms were released. Check whether they're still free."
          : "Your rooms are held while you pay. Complete payment to confirm the stay."
      }
      action={expired || seconds === 0 ? recheck : pay}
    />
  );
}
