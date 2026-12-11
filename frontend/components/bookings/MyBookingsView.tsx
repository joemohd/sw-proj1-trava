"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import { FlightTicket, hasIssuedFlightTicket } from "@/components/flight-bookings/FlightTicket";
import { HotelStayCard } from "./hotels/HotelStayCard";
import {
  ArrowRightIcon,
  Badge,
  Button,
  ButtonLink,
  DownloadIcon,
  EmptyState,
  Eyebrow,
  FlightRoute,
  Heading,
  HotelIcon,
  Pagination,
  PlaneIcon,
  Prose,
  SegmentedControl,
} from "@/components/ui";
import {
  ApiError,
  getFlightETicketUrl,
  listAllMyFlightBookings,
  listMyHotelBookings,
  normalizeBookingStatus,
  type BookingStatus,
  type FlightBookingItem,
  type FlightBookingListResponse,
  type HotelReservationGroupsResponse,
  type HotelReservationSummary,
} from "@/lib/api";
import { DESIGN_TOKENS } from "@/lib/design-tokens";
import {
  bookingStatusTone,
  formatCents,
  formatDuration,
  formatShortDateUtc,
  holdSecondsLeft,
  parseLocalTime,
  plural,
} from "@/lib/format";
import { guestsLabel } from "@/lib/hotels/reservations";
import { ROUTES } from "@/lib/routes";
import { BookingsSkeleton } from "./BookingsSkeleton";

const PAGE_SIZE = DESIGN_TOKENS.DEFAULT_PAGE_SIZE;

type TypeFilter = "all" | "flights" | "hotels";

interface UnifiedFlightBooking {
  kind: "flight";
  id: string;
  status: BookingStatus;
  isOld: boolean;
  sortMs: number;
  item: FlightBookingItem;
}

interface UnifiedHotelBooking {
  kind: "hotel";
  id: string;
  status: BookingStatus;
  isOld: boolean;
  sortMs: number;
  item: HotelReservationSummary;
}

type UnifiedBooking = UnifiedFlightBooking | UnifiedHotelBooking;

export interface MyBookingsViewProps {
  initialFlights: FlightBookingListResponse | null;
  initialHotels: HotelReservationGroupsResponse | null;
}

function toSafeStatus(raw: string): BookingStatus {
  return normalizeBookingStatus(raw) ?? "Confirmed";
}

function flightSortTimestamp(booking: FlightBookingItem): number {
  const iso = booking.segments[0]?.departure.timestamp;
  let parsed = Number.NaN;
  if (iso) {
    parsed = Date.parse(iso);
  }
  if (Number.isNaN(parsed)) {
    return 0;
  }
  return parsed;
}

function hotelSortTimestamp(reservation: HotelReservationSummary): number {
  const parsed = Date.parse(reservation.checkIn);
  if (Number.isNaN(parsed)) {
    return 0;
  }
  return parsed;
}

function parseTypeFilter(value: string | null): TypeFilter {
  if (value === "flights" || value === "hotels") {
    return value;
  }
  return "all";
}

function dayOffsetLabel(
  fromDate: string | undefined,
  toDate: string | undefined,
): string | undefined {
  if (!fromDate || !toDate) {
    return undefined;
  }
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

function loadErrorMessage(err: unknown): string {
  if (err instanceof ApiError && err.status < 500) {
    return err.messages[0] ?? "We couldn't load your bookings.";
  }
  return "We couldn't load your bookings. Please try again.";
}

interface FlightLedgerCardProps {
  booking: FlightBookingItem;
  status: BookingStatus;
  archived: boolean;
  now: number;
}

function FlightLedgerCard({
  booking,
  status,
  archived,
  now,
}: FlightLedgerCardProps) {
  const outbound = booking.segments[0];
  const returnLeg = booking.segments[1];
  const detailHref = ROUTES.flightBookingDetails(booking.id);
  const pending = status === "Pending Payment";
  const confirmed = status === "Confirmed";
  const ticketIssued = hasIssuedFlightTicket(status);
  const holdSeconds = holdSecondsLeft(booking.holdExpiresAt, now);

  let dep: ReturnType<typeof parseLocalTime> | null = null;
  let arr: ReturnType<typeof parseLocalTime> | null = null;
  if (outbound) {
    dep = parseLocalTime(outbound.departure.localTime);
    arr = parseLocalTime(outbound.arrival.localTime);
  }

  const dayOffset = dayOffsetLabel(dep?.date, arr?.date);

  let routeHeading = "Flight booking";
  if (outbound) {
    let routeArrow = "→";
    if (returnLeg) {
      routeArrow = "↔";
    }
    routeHeading = `${outbound.departure.iataCode} ${routeArrow} ${outbound.arrival.iataCode}`;
  }

  let archivedAttr: string | undefined;
  if (archived) {
    archivedAttr = "true";
  }

  let returnFlightText = "";
  let returnDateText = "";
  let stopsLabel = "One way";
  if (returnLeg) {
    returnFlightText = ` & ${returnLeg.flightNumber}`;
    returnDateText = ` – ${formatShortDateUtc(parseLocalTime(returnLeg.departure.localTime).date || returnLeg.departure.timestamp)}`;
    stopsLabel = "Round trip";
  }

  const passengerCount = booking.passengers.length;

  return (
    <article
      className="booking-card"
      data-archived={archivedAttr}
      aria-labelledby={`booking-flight-${booking.id}`}
    >
      <div className="booking-card-top">
        <div className="booking-card-kicker">
          <span className="booking-kind-label">
            <PlaneIcon size={14} aria-hidden="true" />
            Flight
          </span>
          {booking.reference && (!ticketIssued || !outbound) && (
            <span className="booking-ref">Ref. {booking.reference}</span>
          )}
        </div>
        <Badge tone={bookingStatusTone(status)} dot>
          {status}
        </Badge>
      </div>

      <div className="booking-card-body">
        <div className="booking-card-main">
          <h3 id={`booking-flight-${booking.id}`} className="booking-card-title">
            <Link href={detailHref} className="booking-card-stretched-link">
              {routeHeading}
            </Link>
          </h3>

          {outbound && !ticketIssued && (
            <p className="booking-card-subtitle">
              {outbound.airlineName} · {outbound.flightNumber}
              {returnFlightText} ·{" "}
              {formatShortDateUtc(dep?.date ?? outbound.departure.timestamp)}
              {returnDateText}
            </p>
          )}

          {ticketIssued && booking.segments.map((segment, index) => (
            <FlightTicket
              key={`${segment.flightId}-${index}`}
              segment={segment}
              segmentIndex={index}
              reference={booking.reference}
            />
          ))}

          {!ticketIssued && outbound && dep && arr && (
            <div className="booking-card-route">
              <FlightRoute
                departure={{
                  time: dep.time,
                  label: `${outbound.departure.iataCode} · ${outbound.departure.timeZone}`,
                }}
                arrival={{
                  time: arr.time,
                  label: `${outbound.arrival.iataCode} · ${outbound.arrival.timeZone}`,
                  dayOffset,
                }}
                duration={formatDuration(
                  outbound.departure.timestamp,
                  outbound.arrival.timestamp,
                )}
                stopsLabel={stopsLabel}
              />
            </div>
          )}
        </div>

        <div className="booking-card-aside">
          <span className="booking-card-price-label">Total</span>
          <span className="booking-card-price">{formatCents(booking.total)}</span>
          <span className="booking-card-meta">
            {outbound?.cabinName ?? "Cabin"} ·{" "}
            {plural(passengerCount, "passenger", "passengers")}
          </span>
        </div>
      </div>

      <footer className="booking-card-footer">
        <div className="booking-card-actions">
          {pending && holdSeconds !== null && holdSeconds > 0 && (
            <>
              <ButtonLink
                href={ROUTES.paymentCheckout("flight", booking.id)}
                variant="primary"
                size="sm"
              >
                Complete payment
              </ButtonLink>
              <span className="booking-hold-note">
                Held · {Math.ceil(holdSeconds / 60)} min left
              </span>
            </>
          )}
          {pending && (holdSeconds === null || holdSeconds <= 0) && (
            <Badge tone="error">Hold expired</Badge>
          )}
          {confirmed && (
            <a
              href={getFlightETicketUrl(booking.id)}
              className="booking-inline-link"
              download
            >
              <DownloadIcon size={14} aria-hidden="true" />
              Download e-ticket
            </a>
          )}
        </div>

        <span className="booking-card-hint" aria-hidden="true">
          View booking
          <ArrowRightIcon size={14} />
        </span>
      </footer>
    </article>
  );
}

interface HotelLedgerCardProps {
  reservation: HotelReservationSummary;
  status: BookingStatus;
  archived: boolean;
  now: number;
}

function HotelLedgerCard({
  reservation,
  status,
  archived,
  now,
}: HotelLedgerCardProps) {
  const detailHref = ROUTES.hotelBooking(reservation.id);
  const hotelName = reservation.hotel?.name ?? "Hotel no longer listed";
  const pending = status === "Pending Payment";
  const booked = status === "Confirmed" || status === "Completed";
  const holdSeconds = holdSecondsLeft(reservation.holdExpiresAt, now);

  let archivedAttr: string | undefined;
  if (archived) {
    archivedAttr = "true";
  }

  return (
    <article
      className="booking-card"
      data-archived={archivedAttr}
      aria-labelledby={`booking-hotel-${reservation.id}`}
    >
      <div className="booking-card-top">
        <div className="booking-card-kicker">
          <span className="booking-kind-label">
            <HotelIcon size={14} aria-hidden="true" />
            Hotel
          </span>
          {reservation.reference && !booked && (
            <span className="booking-ref">Ref. {reservation.reference}</span>
          )}
        </div>
        <Badge tone={bookingStatusTone(status)} dot>
          {status}
        </Badge>
      </div>

      <div className="booking-card-body">
        <div className="booking-card-main">
          <h3 id={`booking-hotel-${reservation.id}`} className="booking-card-title">
            <Link href={detailHref} className="booking-card-stretched-link">
              {hotelName}
            </Link>
          </h3>

          {booked && <HotelStayCard reservation={reservation} showHotelName={false} />}
          {!booked && (
            <p className="booking-card-subtitle">
              {formatShortDateUtc(reservation.checkIn)} –{" "}
              {formatShortDateUtc(reservation.checkOut)} ·{" "}
              {plural(reservation.nights, "night", "nights")}
            </p>
          )}

          <p className="booking-card-meta">
            {plural(reservation.rooms.length, "room", "rooms")} ·{" "}
            {guestsLabel(reservation.guests)}
          </p>
        </div>

        <div className="booking-card-aside">
          <span className="booking-card-price-label">Total</span>
          <span className="booking-card-price">
            {formatCents(reservation.total)}
          </span>
          <span className="booking-card-meta">
            {plural(reservation.nights, "night", "nights")}
          </span>
        </div>
      </div>

      <footer className="booking-card-footer">
        <div className="booking-card-actions">
          {pending && holdSeconds !== null && holdSeconds > 0 && (
            <>
              <ButtonLink
                href={ROUTES.hotelBookingPay(reservation.id)}
                variant="primary"
                size="sm"
              >
                Complete payment
              </ButtonLink>
              <span className="booking-hold-note">
                Held · {Math.ceil(holdSeconds / 60)} min left
              </span>
            </>
          )}
          {pending && (holdSeconds === null || holdSeconds <= 0) && (
            <Badge tone="error">Hold expired</Badge>
          )}
        </div>

        <span className="booking-card-hint" aria-hidden="true">
          View reservation
          <ArrowRightIcon size={14} />
        </span>
      </footer>
    </article>
  );
}

export function MyBookingsView({
  initialFlights,
  initialHotels,
}: MyBookingsViewProps) {
  const searchParams = useSearchParams();
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(() =>
    parseTypeFilter(searchParams.get("type")),
  );
  const [showOldBookings, setShowOldBookings] = useState(
    () => searchParams.get("old") === "1",
  );
  const [flightsData, setFlightsData] =
    useState<FlightBookingListResponse | null>(initialFlights);
  const [hotelsData, setHotelsData] =
    useState<HotelReservationGroupsResponse | null>(initialHotels);
  const [loading, setLoading] = useState(!initialFlights && !initialHotels);
  const [error, setError] = useState<string | null>(null);
  const [partialError, setPartialError] = useState<string | null>(null);
  const [activePage, setActivePage] = useState(1);
  const [oldPage, setOldPage] = useState(1);
  const [now, setNow] = useState(() => Date.now());

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    setPartialError(null);

    const [flightsRes, hotelsRes] = await Promise.allSettled([
      listAllMyFlightBookings({ cache: "no-store" }),
      listMyHotelBookings({ cache: "no-store" }),
    ]);

    let nextFlights: FlightBookingListResponse | null = null;
    if (flightsRes.status === "fulfilled") {
      nextFlights = flightsRes.value;
    }
    let nextHotels: HotelReservationGroupsResponse | null = null;
    if (hotelsRes.status === "fulfilled") {
      nextHotels = hotelsRes.value;
    }

    setFlightsData(nextFlights);
    setHotelsData(nextHotels);

    if (!nextFlights && !nextHotels) {
      let reason: unknown = null;
      if (flightsRes.status === "rejected") {
        reason = flightsRes.reason;
      } else if (hotelsRes.status === "rejected") {
        reason = hotelsRes.reason;
      }
      setError(loadErrorMessage(reason));
    } else if (!nextFlights) {
      setPartialError("Flight bookings could not be loaded right now.");
    } else if (!nextHotels) {
      setPartialError("Hotel reservations could not be loaded right now.");
    }

    setLoading(false);
  };

  useEffect(() => {
    if (initialFlights || initialHotels) {
      return;
    }
    let active = true;

    Promise.allSettled([
      listAllMyFlightBookings({ cache: "no-store" }),
      listMyHotelBookings({ cache: "no-store" }),
    ]).then(([flightsRes, hotelsRes]) => {
      if (!active) {
        return;
      }
      let nextFlights: FlightBookingListResponse | null = null;
      if (flightsRes.status === "fulfilled") {
        nextFlights = flightsRes.value;
      }
      let nextHotels: HotelReservationGroupsResponse | null = null;
      if (hotelsRes.status === "fulfilled") {
        nextHotels = hotelsRes.value;
      }

      setFlightsData(nextFlights);
      setHotelsData(nextHotels);

      if (!nextFlights && !nextHotels) {
        let reason: unknown = null;
        if (flightsRes.status === "rejected") {
          reason = flightsRes.reason;
        } else if (hotelsRes.status === "rejected") {
          reason = hotelsRes.reason;
        }
        setError(loadErrorMessage(reason));
      } else if (!nextFlights) {
        setPartialError("Flight bookings could not be loaded right now.");
      } else if (!nextHotels) {
        setPartialError("Hotel reservations could not be loaded right now.");
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [initialFlights, initialHotels]);

  const { activeBookings, oldBookings, counts } = useMemo(() => {
    const activeList: UnifiedBooking[] = [];
    const oldList: UnifiedBooking[] = [];
    const seenHotelIds = new Set<string>();

    if (flightsData) {
      for (const item of flightsData.upcoming.items) {
        activeList.push({
          kind: "flight",
          id: item.id,
          status: toSafeStatus(item.status),
          isOld: false,
          sortMs: flightSortTimestamp(item),
          item,
        });
      }
      for (const item of [
        ...flightsData.past.items,
        ...flightsData.cancelled.items,
      ]) {
        oldList.push({
          kind: "flight",
          id: item.id,
          status: toSafeStatus(item.status),
          isOld: true,
          sortMs: flightSortTimestamp(item),
          item,
        });
      }
    }

    if (hotelsData) {
      for (const item of [
        ...(hotelsData.pendingPayment ?? []),
        ...hotelsData.upcoming,
      ]) {
        if (seenHotelIds.has(item.id)) {
          continue;
        }
        seenHotelIds.add(item.id);
        activeList.push({
          kind: "hotel",
          id: item.id,
          status: toSafeStatus(item.status),
          isOld: false,
          sortMs: hotelSortTimestamp(item),
          item,
        });
      }
      for (const item of [...hotelsData.past, ...hotelsData.cancelled]) {
        if (seenHotelIds.has(item.id)) {
          continue;
        }
        seenHotelIds.add(item.id);
        oldList.push({
          kind: "hotel",
          id: item.id,
          status: toSafeStatus(item.status),
          isOld: true,
          sortMs: hotelSortTimestamp(item),
          item,
        });
      }
    }

    activeList.sort((a, b) => {
      let aPending = 1;
      if (a.status === "Pending Payment") {
        aPending = 0;
      }
      let bPending = 1;
      if (b.status === "Pending Payment") {
        bPending = 0;
      }
      if (aPending !== bPending) {
        return aPending - bPending;
      }
      return a.sortMs - b.sortMs;
    });

    oldList.sort((a, b) => b.sortMs - a.sortMs);

    const matchesFilter = (entry: UnifiedBooking) =>
      typeFilter === "all" ||
      (typeFilter === "flights" && entry.kind === "flight") ||
      (typeFilter === "hotels" && entry.kind === "hotel");

    const filteredActive = activeList.filter(matchesFilter);
    const filteredOld = oldList.filter(matchesFilter);

    const allCombined = [...activeList, ...oldList];
    return {
      activeBookings: filteredActive,
      oldBookings: filteredOld,
      counts: {
        allActive: activeList.length,
        allOld: oldList.length,
        flights: allCombined.filter((b) => b.kind === "flight").length,
        hotels: allCombined.filter((b) => b.kind === "hotel").length,
      },
    };
  }, [flightsData, hotelsData, typeFilter]);

  const hasActivePendingHold = useMemo(() => {
    return activeBookings.some((entry) => {
      if (entry.status !== "Pending Payment") {
        return false;
      }
      const left = holdSecondsLeft(entry.item.holdExpiresAt, now);
      return left !== null && left > 0;
    });
  }, [activeBookings, now]);

  useEffect(() => {
    if (!hasActivePendingHold) {
      return;
    }
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [hasActivePendingHold]);

  const handleTypeChange = (next: TypeFilter) => {
    setTypeFilter(next);
    setActivePage(1);
    setOldPage(1);
    const url = new URL(window.location.href);
    if (next === "all") {
      url.searchParams.delete("type");
    }
    else {
      url.searchParams.set("type", next);
    }
    window.history.replaceState(null, "", url);
  };

  const toggleOldBookings = () => {
    setShowOldBookings((prev) => {
      const next = !prev;
      setOldPage(1);
      const url = new URL(window.location.href);
      if (next) {
        url.searchParams.set("old", "1");
      }
      else {
        url.searchParams.delete("old");
      }
      window.history.replaceState(null, "", url);
      return next;
    });
  };

  const visibleActive = activeBookings.slice(
    (activePage - 1) * PAGE_SIZE,
    activePage * PAGE_SIZE,
  );
  const visibleOld = oldBookings.slice(
    (oldPage - 1) * PAGE_SIZE,
    oldPage * PAGE_SIZE,
  );

  const renderBookingListItem = (
    entry: UnifiedBooking,
    archived: boolean,
  ): ReactNode => {
    let card: ReactNode;
    if (entry.kind === "flight") {
      card = (
        <FlightLedgerCard
          booking={entry.item}
          status={entry.status}
          archived={archived}
          now={now}
        />
      );
    } else {
      card = (
        <HotelLedgerCard
          reservation={entry.item}
          status={entry.status}
          archived={archived}
          now={now}
        />
      );
    }

    return <li key={`${entry.kind}-${entry.id}`}>{card}</li>;
  };

  let archiveToggleLabel = "Show old bookings";
  if (showOldBookings) {
    archiveToggleLabel = "Hide old bookings";
  }

  let emptyTitle = "No upcoming bookings";
  if (typeFilter === "flights") {
    emptyTitle = "No upcoming flights";
  } else if (typeFilter === "hotels") {
    emptyTitle = "No upcoming hotel stays";
  }

  let emptyDescription =
    "Search for flights or browse hotels to plan your next trip.";
  if (oldBookings.length > 0 && !showOldBookings) {
    emptyDescription =
      "Your next flight or hotel stay will appear here. You can also view your past and cancelled bookings.";
  }

  let activeSectionBody: ReactNode;
  if (visibleActive.length === 0) {
    activeSectionBody = (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={
          <div className="flex flex-wrap justify-center gap-3">
            {typeFilter !== "hotels" && (
              <ButtonLink href={ROUTES.flights} variant="primary" size="sm">
                Search flights
              </ButtonLink>
            )}
            {typeFilter !== "flights" && (
              <ButtonLink href={ROUTES.hotels} variant="secondary" size="sm">
                Browse hotels
              </ButtonLink>
            )}
            {oldBookings.length > 0 && !showOldBookings && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={toggleOldBookings}
              >
                Show old bookings ({oldBookings.length})
              </Button>
            )}
          </div>
        }
      />
    );
  } else {
    activeSectionBody = (
      <ul className="bookings-list">
        {visibleActive.map((entry) => renderBookingListItem(entry, false))}
      </ul>
    );
  }

  let oldSectionBody: ReactNode;
  if (visibleOld.length === 0) {
    oldSectionBody = (
      <EmptyState
        title="No old bookings"
        description="Completed trips, cancelled bookings, and expired holds will be archived here."
      />
    );
  } else {
    oldSectionBody = (
      <ul className="bookings-list">
        {visibleOld.map((entry) => renderBookingListItem(entry, true))}
      </ul>
    );
  }

  let mainContent: ReactNode;
  if (loading) {
    mainContent = <BookingsSkeleton rows={3} inline />;
  } else if (error) {
    mainContent = (
      <div className="bookings-error-panel" role="alert">
        <p className="bookings-error-title">Bookings unavailable</p>
        <p className="bookings-error-copy">{error}</p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void loadAll()}
        >
          Try again
        </Button>
      </div>
    );
  } else {
    mainContent = (
      <>
        {partialError && (
          <p className="bookings-partial-notice" role="status">
            {partialError}
          </p>
        )}

        <div className="bookings-toolbar">
          <SegmentedControl<TypeFilter>
            label="Filter bookings by type"
            name="booking-type-filter"
            className="bookings-type-filter"
            options={[
              {
                value: "all",
                label: `All (${counts.allActive + counts.allOld})`,
              },
              { value: "flights", label: `Flights (${counts.flights})` },
              { value: "hotels", label: `Hotels (${counts.hotels})` },
            ]}
            value={typeFilter}
            onChange={handleTypeChange}
          />

          <button
            type="button"
            className="bookings-archive-toggle"
            aria-expanded={showOldBookings}
            aria-controls="old-bookings-section"
            onClick={toggleOldBookings}
          >
            <span>{archiveToggleLabel}</span>
            <span className="bookings-archive-count">
              {oldBookings.length}
            </span>
          </button>
        </div>

        <section
          className="bookings-section"
          aria-labelledby="upcoming-bookings-heading"
          aria-live="polite"
        >
          <div className="bookings-section-head">
            <h2
              id="upcoming-bookings-heading"
              className="bookings-section-title"
            >
              Upcoming &amp; active
            </h2>
            <p className="bookings-section-note">
              {plural(activeBookings.length, "booking", "bookings")}
            </p>
          </div>

          {activeSectionBody}

          {activeBookings.length > PAGE_SIZE && (
            <div className="bookings-pagination">
              <Pagination
                page={activePage}
                totalItems={activeBookings.length}
                pageSize={PAGE_SIZE}
                onPageChange={setActivePage}
                ariaLabel="Upcoming bookings pages"
              />
            </div>
          )}
        </section>

        {showOldBookings && (
          <section
            id="old-bookings-section"
            className="bookings-archive-band"
            aria-labelledby="old-bookings-heading"
            aria-live="polite"
          >
            <div className="bookings-section-head">
              <h2
                id="old-bookings-heading"
                className="bookings-section-title"
              >
                Past &amp; cancelled
              </h2>
              <p className="bookings-section-note">
                {plural(oldBookings.length, "archived booking", "archived bookings")}
              </p>
            </div>

            {oldSectionBody}

            {oldBookings.length > PAGE_SIZE && (
              <div className="bookings-pagination">
                <Pagination
                  page={oldPage}
                  totalItems={oldBookings.length}
                  pageSize={PAGE_SIZE}
                  onPageChange={setOldPage}
                  ariaLabel="Past and cancelled bookings pages"
                />
              </div>
            )}
          </section>
        )}
      </>
    );
  }

  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="My bookings">
      {() => (
        <div className="app-container bookings-page">
          <header className="bookings-masthead">
            <div className="bookings-masthead-copy">
              <Eyebrow>Travel dossier</Eyebrow>
              <Heading as="h1">My bookings</Heading>
              <Prose variant="lead">
                Your upcoming flights and hotel stays in one chronological ledger.
              </Prose>
            </div>

            {!loading && !error && (
              <div className="bookings-masthead-stats" role="group" aria-label="Booking counts">
                <span>
                  {plural(counts.allActive, "upcoming booking", "upcoming bookings")}
                </span>
                {counts.allOld > 0 && (
                  <>
                    <span className="bookings-stat-divider" aria-hidden="true" />
                    <span>
                      {plural(counts.allOld, "past or cancelled", "past or cancelled")}
                    </span>
                  </>
                )}
              </div>
            )}
          </header>

          {mainContent}
        </div>
      )}
    </AuthenticatedShell>
  );
}
