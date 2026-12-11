"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button, ButtonLink, Dialog, SkeletonLine } from "@/components/ui";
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
import { ROUTES } from "@/lib/routes";
import { describeApiError, formatDateWithYear, formatDayDate } from "../itinerary-helpers";

interface BookingChoice {
  id: string;
  type: "flight" | "hotel";
  title: string;
  detail: string;
  price: string;
}

function isLinkable(status: string): boolean {
  const normalized = status.toLowerCase();
  return normalized === "confirmed" || normalized === "completed";
}

const MAX_PAGES = 10;

function pageCountFor(total: number, pageSize: number): number {
  const safeSize = Math.max(1, pageSize);
  return Math.ceil(total / safeSize);
}

async function loadFlightBookings(signal: AbortSignal): Promise<FlightBookingItem[]> {
  const first = await listMyFlightBookings({ upcomingPage: 1, pastPage: 1 }, { signal });
  const items: FlightBookingItem[] = [...first.upcoming.items, ...first.past.items];

  const upcomingPages = pageCountFor(first.upcoming.total, first.upcoming.pageSize);
  const pastPages = pageCountFor(first.past.total, first.past.pageSize);
  const totalPages = Math.min(Math.max(upcomingPages, pastPages, 1), MAX_PAGES);

  if (totalPages <= 1) {
    return items;
  }

  const pageNumbers = Array.from({ length: totalPages - 1 }, (_, index) => index + 2);
  const settled = await Promise.allSettled(
    pageNumbers.map((page) =>
      listMyFlightBookings({ upcomingPage: page, pastPage: page }, { signal }),
    ),
  );

  for (const result of settled) {
    if (result.status === "fulfilled") {
      items.push(...result.value.upcoming.items, ...result.value.past.items);
    }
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
    let route = "Flight";
    if (first && last) {
      route = `${first.departure.iataCode} to ${last.arrival.iataCode}`;
    }
    let date = "";
    let flightLabel = "";
    if (first) {
      date = formatDateWithYear(first.departure.localTime);
      flightLabel = ` · ${first.airlineName} ${first.flightNumber}`;
    }
    return {
      id: booking.id,
      type: "flight" as const,
      title: `${route}${flightLabel}`,
      detail: [date, booking.reference, booking.status].filter(Boolean).join(" · "),
      price: formatCents(booking.total),
    };
  });

  const hotelChoices = [...hotels.upcoming, ...hotels.past]
    .filter((booking) => isLinkable(booking.status))
    .map((booking) => {
      let nightLabel = "nights";
      if (booking.nights === 1) {
        nightLabel = "night";
      }
      let price = "";
      if (booking.total !== null) {
        price = formatCents(booking.total);
      }
      return {
        id: booking.id,
        type: "hotel" as const,
        title: booking.hotel?.name ?? "Hotel stay",
        detail: [
          `${formatDateWithYear(booking.checkIn)}, ${booking.nights} ${nightLabel}`,
          booking.reference,
          booking.status,
        ]
          .filter(Boolean)
          .join(" · "),
        price,
      };
    });

  const seen = new Set<string>();
  return [...flightChoices, ...hotelChoices].filter((choice) => {
    if (seen.has(choice.id)) {
      return false;
    }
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

interface BookingChoicesFetchState {
  attempt: number;
  choices: BookingChoice[] | null;
  error: string | null;
}

export function LinkBookingDialog({ open, onOpenChange, itinerary, day, run }: LinkBookingDialogProps) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<BookingChoicesFetchState>({
    attempt: -1,
    choices: null,
    error: null,
  });
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const settled = state.attempt === attempt;

  useEffect(() => {
    if (!open || settled) {
      return;
    }
    const controller = new AbortController();
    loadChoices(controller.signal)
      .then((choices) => {
        if (!controller.signal.aborted) {
          setState({ attempt, choices, error: null });
        }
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
    if (linkingId) {
      return;
    }
    setLinkingId(choice.id);
    setLinkError(null);
    try {
      await run(
        () => linkItineraryBooking(itinerary.id, { bookingId: choice.id, dayId: day.id }),
        `Booking linked to day ${day.dayNumber}`,
      );
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setLinkError("This booking is already linked to this itinerary.");
      } else {
        setLinkError(describeApiError(err, "The booking could not be linked. Try again."));
      }
    } finally {
      setLinkingId(null);
    }
  };

  let bodyContent: ReactNode;
  if (state.error && settled) {
    bodyContent = (
      <div className="itn-inline-form" role="alert">
        <p className="itn-form-error">{state.error}</p>
        <Button variant="secondary" size="sm" onClick={() => setAttempt((value) => value + 1)}>
          Try again
        </Button>
      </div>
    );
  } else if (!settled) {
    bodyContent = (
      <div className="itn-skeleton-stack" role="status" aria-busy="true" aria-label="Loading your bookings">
        <SkeletonLine />
        <SkeletonLine />
        <SkeletonLine variant="short" />
      </div>
    );
  } else if (available.length === 0) {
    bodyContent = (
      <div className="itn-choice-empty">
        <p className="itn-notice">
          No confirmed bookings left to link. Bookings appear here once they are paid and
          confirmed.
        </p>
        <div className="itn-form-actions">
          <ButtonLink href={ROUTES.flights} variant="secondary" size="sm">
            Find flights
          </ButtonLink>
          <ButtonLink href={ROUTES.hotels} variant="secondary" size="sm">
            Browse hotels
          </ButtonLink>
        </div>
      </div>
    );
  } else {
    bodyContent = (
      <ul className="itn-choice-list" aria-label="Bookings you can link">
        {available.map((choice) => {
          let typeLabel = "Hotel";
          if (choice.type === "flight") {
            typeLabel = "Flight";
          }
          let buttonStatus: "pending" | "idle" = "idle";
          if (linkingId === choice.id) {
            buttonStatus = "pending";
          }
          return (
            <li key={choice.id} className="itn-choice">
              <div className="itn-entry-main">
                <span className="itn-entry-label">
                  {typeLabel} · {choice.title}
                </span>
                <span className="itn-entry-sub">{choice.detail}</span>
              </div>
              <div className="itn-choice-side">
                {choice.price && (
                  <span className="itn-amount tabular-val">{choice.price}</span>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleLink(choice)}
                  disabled={Boolean(linkingId)}
                  status={buttonStatus}
                  pendingLabel="Linking…"
                  aria-label={`Link ${choice.title} to day ${day.dayNumber}`}
                >
                  Link
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (linkingId && !next) {
          return;
        }
        if (!next) {
          setLinkError(null);
        }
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

        {bodyContent}

        {linkError && (
          <p className="itn-form-error" role="alert">
            {linkError}
          </p>
        )}
      </div>
    </Dialog>
  );
}
