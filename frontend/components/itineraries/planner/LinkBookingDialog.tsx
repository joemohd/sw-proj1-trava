"use client";

import { useEffect, useState } from "react";
import { Button, Dialog, SkeletonLine } from "@/components/ui";
import {
  ApiError,
  linkItineraryBooking,
  listMyFlightBookings,
  listMyHotelBookings,
  type FlightBookingItem,
  type ItineraryDay,
  type ItineraryDetail,
} from "@/lib/api";
import { formatCents } from "@/lib/format";
import { describeApiError, formatDateWithYear, formatDayDate } from "../itinerary-helpers";

interface BookingChoice {
  id: string;
  type: "flight" | "hotel";
  title: string;
  detail: string;
  price: string;
}

/** ITN-27: only Confirmed or Completed bookings can be linked (statuses vary in case). */
function isLinkable(status: string): boolean {
  const normalized = status.toLowerCase();
  return normalized === "confirmed" || normalized === "completed";
}

const MAX_PAGES = 10;

/** Every upcoming and past flight booking, page by page (GEN-05: 10 per page). */
async function loadFlightBookings(signal: AbortSignal): Promise<FlightBookingItem[]> {
  const items: FlightBookingItem[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const response = await listMyFlightBookings({ upcomingPage: page, pastPage: page }, { signal });
    items.push(...response.upcoming.items, ...response.past.items);
    const morePages = [response.upcoming, response.past].some(
      (group) => group.page * group.pageSize < group.total,
    );
    if (!morePages) break;
  }
  return items;
}

async function loadChoices(signal: AbortSignal): Promise<BookingChoice[]> {
  const [flights, hotels] = await Promise.all([
    loadFlightBookings(signal),
    listMyHotelBookings({ signal }),
  ]);

  const flightChoices = flights.filter((booking) => isLinkable(booking.status)).map((booking) => {
    const first = booking.segments[0];
    const last = booking.segments[booking.segments.length - 1];
    const route = first && last ? `${first.departure.iataCode} to ${last.arrival.iataCode}` : "Flight";
    const date = first ? formatDateWithYear(first.departure.localTime) : "";
    return {
      id: booking.id,
      type: "flight" as const,
      title: `${route}${first ? ` · ${first.airlineName} ${first.flightNumber}` : ""}`,
      detail: [date, booking.reference, booking.status].filter(Boolean).join(" · "),
      price: formatCents(booking.total),
    };
  });

  const hotelChoices = [...hotels.upcoming, ...hotels.past]
    .filter((booking) => isLinkable(booking.status))
    .map((booking) => ({
      id: booking.id,
      type: "hotel" as const,
      title: booking.hotel?.name ?? "Hotel stay",
      detail: [
        `${formatDateWithYear(booking.checkIn)}, ${booking.nights} ${booking.nights === 1 ? "night" : "nights"}`,
        booking.reference,
        booking.status,
      ]
        .filter(Boolean)
        .join(" · "),
      price: booking.total !== null ? formatCents(booking.total) : "",
    }));

  // A booking appears once even if both groups list it
  const seen = new Set<string>();
  return [...flightChoices, ...hotelChoices].filter((choice) => {
    if (seen.has(choice.id)) return false;
    seen.add(choice.id);
    return true;
  });
}

export interface LinkBookingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itinerary: ItineraryDetail;
  day: ItineraryDay;
  run: (action: () => Promise<ItineraryDetail>, success: string) => Promise<ItineraryDetail>;
}

/** ITN-27: link one of your confirmed flight or hotel bookings to a day. */
export function LinkBookingDialog({ open, onOpenChange, itinerary, day, run }: LinkBookingDialogProps) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{
    attempt: number;
    choices: BookingChoice[] | null;
    error: string | null;
  }>({ attempt: -1, choices: null, error: null });
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const settled = state.attempt === attempt;

  useEffect(() => {
    if (!open || settled) return;
    const controller = new AbortController();
    loadChoices(controller.signal)
      .then((choices) => {
        if (!controller.signal.aborted) setState({ attempt, choices, error: null });
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setState({ attempt, choices: null, error: describeApiError(err, "Your bookings could not be loaded.") });
        }
      });
    return () => controller.abort();
  }, [open, attempt, settled]);

  const linkedIds = new Set(itinerary.days.flatMap((item) => item.bookings.map((booking) => booking.id)));
  const available = (state.choices ?? []).filter((choice) => !linkedIds.has(choice.id));

  const handleLink = async (choice: BookingChoice) => {
    if (linkingId) return;
    setLinkingId(choice.id);
    setLinkError(null);
    try {
      await run(
        () => linkItineraryBooking(itinerary.id, { bookingId: choice.id, dayId: day.id }),
        `Booking linked to day ${day.dayNumber}`,
      );
      onOpenChange(false);
    } catch (err) {
      setLinkError(
        err instanceof ApiError && err.status === 409
          ? "This booking is already linked to this itinerary."
          : describeApiError(err, "The booking could not be linked. Try again."),
      );
    } finally {
      setLinkingId(null);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (linkingId && !next) return;
        if (!next) setLinkError(null);
        onOpenChange(next);
      }}
      label="Linked bookings"
      title={`Link a booking to day ${day.dayNumber}`}
      lightDismiss={!linkingId}
      footer={
        <Button variant="secondary" size="sm" disabled={Boolean(linkingId)} onClick={() => onOpenChange(false)}>
          Close
        </Button>
      }
    >
      <div className="itn-dialog-form">
        <p className="itn-dialog-copy">
          Day {day.dayNumber}, {formatDayDate(day.date)} in {day.city.name}. Only confirmed or
          completed bookings can be linked. Prices stay in the platform currency.
        </p>

        {state.error && settled ? (
          <div className="itn-inline-form" role="alert">
            <p className="itn-form-error">{state.error}</p>
            <Button variant="secondary" size="sm" onClick={() => setAttempt((value) => value + 1)}>
              Try again
            </Button>
          </div>
        ) : !settled ? (
          <div className="itn-skeleton-stack" role="status" aria-busy="true" aria-label="Loading your bookings">
            <SkeletonLine />
            <SkeletonLine />
            <SkeletonLine variant="short" />
          </div>
        ) : available.length === 0 ? (
          <p className="itn-notice">
            No confirmed bookings left to link. Bookings appear here once they are paid and
            confirmed.
          </p>
        ) : (
          <ul className="itn-choice-list" aria-label="Bookings you can link">
            {available.map((choice) => (
              <li key={choice.id} className="itn-choice">
                <div className="itn-entry-main">
                  <span className="itn-entry-label">
                    {choice.type === "flight" ? "Flight" : "Hotel"} · {choice.title}
                  </span>
                  <span className="itn-entry-sub">
                    {choice.detail}
                    {choice.price && ` · ${choice.price}`}
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleLink(choice)}
                  disabled={Boolean(linkingId)}
                  status={linkingId === choice.id ? "pending" : "idle"}
                  pendingLabel="Linking…"
                  aria-label={`Link ${choice.title} to day ${day.dayNumber}`}
                >
                  Link
                </Button>
              </li>
            ))}
          </ul>
        )}

        {linkError && (
          <p className="itn-form-error" role="alert">
            {linkError}
          </p>
        )}
      </div>
    </Dialog>
  );
}
