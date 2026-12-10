"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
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
  type BadgeTone,
} from "@/components/ui";
import {
  ApiError,
  getFlightETicketUrl,
  listMyFlightBookings,
  listMyHotelBookings,
  normalizeBookingStatus,
  type BookingStatus,
  type FlightBookingItem,
  type FlightBookingListResponse,
  type HotelReservationGroupsResponse,
  type HotelReservationSummary,
} from "@/lib/api";
import {
  formatCents,
  formatDuration,
  formatShortDateUtc,
  parseLocalTime,
} from "@/lib/format";
import { hotelCheckoutHref } from "@/lib/hotels/booking";
import { formatTime, guestsLabel, plural } from "@/lib/hotels/reservations";
import { ROUTES } from "@/lib/routes";
import { BookingsSkeleton } from "./BookingsSkeleton";

const PAGE_SIZE = 10;

type TypeFilter = "all" | "flights" | "hotels";

type UnifiedBooking =
  | {
      kind: "flight";
      id: string;
      status: BookingStatus;
      isOld: boolean;
      sortMs: number;
      item: FlightBookingItem;
    }
  | {
      kind: "hotel";
      id: string;
      status: BookingStatus;
      isOld: boolean;
      sortMs: number;
      item: HotelReservationSummary;
    };

export interface MyBookingsViewProps {
  initialFlights: FlightBookingListResponse | null;
  initialHotels: HotelReservationGroupsResponse | null;
}

function statusBadgeTone(status: BookingStatus): BadgeTone {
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

function toSafeStatus(raw: string): BookingStatus {
  return normalizeBookingStatus(raw) ?? "Confirmed";
}

function flightSortTimestamp(booking: FlightBookingItem): number {
  const iso = booking.segments[0]?.departure.timestamp;
  const parsed = iso ? Date.parse(iso) : Number.NaN;
  return Number.isNaN(parsed) ? 0 : parsed;
}

function hotelSortTimestamp(reservation: HotelReservationSummary): number {
  const parsed = Date.parse(reservation.checkIn);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function parseTypeFilter(value: string | null): TypeFilter {
  if (value === "flights" || value === "hotels") return value;
  return "all";
}

function loadErrorMessage(err: unknown): string {
  return err instanceof ApiError && err.status < 500
    ? (err.messages[0] ?? "We couldn't load your bookings.")
    : "We couldn't load your bookings. Please try again.";
}

function FlightLedgerCard({
  booking,
  status,
  archived,
}: {
  booking: FlightBookingItem;
  status: BookingStatus;
  archived: boolean;
}) {
  const outbound = booking.segments[0];
  const returnLeg = booking.segments[1];
  const detailHref = ROUTES.flightBookingDetails(booking.id);
  const pending = status === "Pending Payment";
  const confirmed = status === "Confirmed";

  const dep = outbound ? parseLocalTime(outbound.departure.localTime) : null;
  const arr = outbound ? parseLocalTime(outbound.arrival.localTime) : null;
  const dayOffset =
    dep?.date && arr?.date && arr.date > dep.date ? "+1" : undefined;

  const routeHeading = outbound
    ? `${outbound.departure.iataCode} ${returnLeg ? "↔" : "→"} ${outbound.arrival.iataCode}`
    : "Flight booking";

  const passengerCount = booking.passengers.length;

  return (
    <article
      className="booking-card"
      data-archived={archived ? "true" : undefined}
      aria-labelledby={`booking-flight-${booking.id}`}
    >
      <div className="booking-card-top">
        <div className="booking-card-kicker">
          <span className="booking-kind-label">
            <PlaneIcon size={14} aria-hidden="true" />
            Flight
          </span>
          {booking.reference && (
            <span className="booking-ref">Ref. {booking.reference}</span>
          )}
        </div>
        <Badge tone={statusBadgeTone(status)} dot>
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

          {outbound && (
            <p className="booking-card-subtitle">
              {outbound.airlineName} · {outbound.flightNumber}
              {returnLeg ? ` & ${returnLeg.flightNumber}` : ""} ·{" "}
              {formatShortDateUtc(dep?.date ?? outbound.departure.timestamp)}
              {returnLeg
                ? ` – ${formatShortDateUtc(parseLocalTime(returnLeg.departure.localTime).date || returnLeg.departure.timestamp)}`
                : ""}
            </p>
          )}

          {outbound && dep && arr && (
            <div className="booking-card-route">
              <FlightRoute
                departure={{
                  time: dep.time,
                  label: `${outbound.departure.iataCode} · Local`,
                }}
                arrival={{
                  time: arr.time,
                  label: `${outbound.arrival.iataCode} · Local`,
                  dayOffset,
                }}
                duration={formatDuration(
                  outbound.departure.timestamp,
                  outbound.arrival.timestamp,
                )}
                stopsLabel={returnLeg ? "Round trip" : "One way"}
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
          {pending && (
            <>
              <ButtonLink
                href={ROUTES.paymentCheckout("flight", booking.id)}
                variant="primary"
                size="sm"
              >
                Complete payment
              </ButtonLink>
              {booking.holdExpiresAt && (
                <span className="booking-hold-note">
                  Held until {formatTime(booking.holdExpiresAt)}
                </span>
              )}
            </>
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

function HotelLedgerCard({
  reservation,
  status,
  archived,
}: {
  reservation: HotelReservationSummary;
  status: BookingStatus;
  archived: boolean;
}) {
  const detailHref = ROUTES.hotelBooking(reservation.id);
  const hotelName = reservation.hotel?.name ?? "Hotel no longer listed";
  const pending = status === "Pending Payment";

  return (
    <article
      className="booking-card"
      data-archived={archived ? "true" : undefined}
      aria-labelledby={`booking-hotel-${reservation.id}`}
    >
      <div className="booking-card-top">
        <div className="booking-card-kicker">
          <span className="booking-kind-label">
            <HotelIcon size={14} aria-hidden="true" />
            Hotel
          </span>
          {reservation.reference && (
            <span className="booking-ref">Ref. {reservation.reference}</span>
          )}
        </div>
        <Badge tone={statusBadgeTone(status)} dot>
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

          <p className="booking-card-subtitle">
            {formatShortDateUtc(reservation.checkIn)} –{" "}
            {formatShortDateUtc(reservation.checkOut)} ·{" "}
            {plural(reservation.nights, "night", "nights")}
          </p>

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
          {pending && (
            <>
              <ButtonLink
                href={hotelCheckoutHref(reservation.id)}
                variant="primary"
                size="sm"
              >
                Complete payment
              </ButtonLink>
              {reservation.holdExpiresAt && (
                <span className="booking-hold-note">
                  Held until {formatTime(reservation.holdExpiresAt)}
                </span>
              )}
            </>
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

/**
 * Unified "My bookings" page (FLT-25, HTL-20): shows active & upcoming flight
 * and hotel bookings by default, with an optional toggle button to reveal old
 * (past & cancelled/expired) bookings.
 */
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

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    setPartialError(null);

    const [flightsRes, hotelsRes] = await Promise.allSettled([
      listMyFlightBookings(undefined, { cache: "no-store" }),
      listMyHotelBookings({ cache: "no-store" }),
    ]);

    const nextFlights =
      flightsRes.status === "fulfilled" ? flightsRes.value : null;
    const nextHotels =
      hotelsRes.status === "fulfilled" ? hotelsRes.value : null;

    setFlightsData(nextFlights);
    setHotelsData(nextHotels);

    if (!nextFlights && !nextHotels) {
      const reason =
        flightsRes.status === "rejected"
          ? flightsRes.reason
          : hotelsRes.status === "rejected"
            ? hotelsRes.reason
            : null;
      setError(loadErrorMessage(reason));
    } else if (!nextFlights) {
      setPartialError("Flight bookings could not be loaded right now.");
    } else if (!nextHotels) {
      setPartialError("Hotel reservations could not be loaded right now.");
    }

    setLoading(false);
  };

  useEffect(() => {
    if (initialFlights || initialHotels) return;
    let active = true;

    Promise.allSettled([
      listMyFlightBookings(undefined, { cache: "no-store" }),
      listMyHotelBookings({ cache: "no-store" }),
    ]).then(([flightsRes, hotelsRes]) => {
      if (!active) return;
      const nextFlights =
        flightsRes.status === "fulfilled" ? flightsRes.value : null;
      const nextHotels =
        hotelsRes.status === "fulfilled" ? hotelsRes.value : null;

      setFlightsData(nextFlights);
      setHotelsData(nextHotels);

      if (!nextFlights && !nextHotels) {
        const reason =
          flightsRes.status === "rejected"
            ? flightsRes.reason
            : hotelsRes.status === "rejected"
              ? hotelsRes.reason
              : null;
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
        if (seenHotelIds.has(item.id)) continue;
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
        if (seenHotelIds.has(item.id)) continue;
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

    // Active bookings: Pending Payment holds first, then soonest departure/check-in first.
    activeList.sort((a, b) => {
      const aPending = a.status === "Pending Payment" ? 0 : 1;
      const bPending = b.status === "Pending Payment" ? 0 : 1;
      if (aPending !== bPending) return aPending - bPending;
      return a.sortMs - b.sortMs;
    });

    // Old bookings: most recent first.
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

  const handleTypeChange = (next: TypeFilter) => {
    setTypeFilter(next);
    setActivePage(1);
    setOldPage(1);
    const url = new URL(window.location.href);
    if (next === "all") url.searchParams.delete("type");
    else url.searchParams.set("type", next);
    window.history.replaceState(null, "", url);
  };

  const toggleOldBookings = () => {
    setShowOldBookings((prev) => {
      const next = !prev;
      setOldPage(1);
      const url = new URL(window.location.href);
      if (next) url.searchParams.set("old", "1");
      else url.searchParams.delete("old");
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
              <div className="bookings-masthead-stats" aria-label="Booking counts">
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

          {loading ? (
            <BookingsSkeleton rows={3} />
          ) : error ? (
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
          ) : (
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
                  aria-pressed={showOldBookings}
                  aria-expanded={showOldBookings}
                  aria-controls="old-bookings-section"
                  onClick={toggleOldBookings}
                >
                  <span>
                    {showOldBookings ? "Hide old bookings" : "Show old bookings"}
                  </span>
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

                {visibleActive.length === 0 ? (
                  <EmptyState
                    title={
                      typeFilter === "flights"
                        ? "No upcoming flights"
                        : typeFilter === "hotels"
                          ? "No upcoming hotel stays"
                          : "No upcoming bookings"
                    }
                    description={
                      oldBookings.length > 0 && !showOldBookings
                        ? "Your next flight or hotel stay will appear here. You can also view your past and cancelled bookings."
                        : "Search for flights or browse hotels to plan your next trip."
                    }
                    action={
                      <div className="flex flex-wrap justify-center gap-3">
                        {typeFilter !== "hotels" && (
                          <ButtonLink
                            href={ROUTES.flights}
                            variant="primary"
                            size="sm"
                          >
                            Search flights
                          </ButtonLink>
                        )}
                        {typeFilter !== "flights" && (
                          <ButtonLink
                            href={ROUTES.hotels}
                            variant="secondary"
                            size="sm"
                          >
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
                ) : (
                  <ul className="bookings-list">
                    {visibleActive.map((entry) => (
                      <li key={`${entry.kind}-${entry.id}`}>
                        {entry.kind === "flight" ? (
                          <FlightLedgerCard
                            booking={entry.item}
                            status={entry.status}
                            archived={false}
                          />
                        ) : (
                          <HotelLedgerCard
                            reservation={entry.item}
                            status={entry.status}
                            archived={false}
                          />
                        )}
                      </li>
                    ))}
                  </ul>
                )}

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

                  {visibleOld.length === 0 ? (
                    <EmptyState
                      title="No old bookings"
                      description="Completed trips, cancelled bookings, and expired holds will be archived here."
                    />
                  ) : (
                    <ul className="bookings-list">
                      {visibleOld.map((entry) => (
                        <li key={`${entry.kind}-${entry.id}`}>
                          {entry.kind === "flight" ? (
                            <FlightLedgerCard
                              booking={entry.item}
                              status={entry.status}
                              archived
                            />
                          ) : (
                            <HotelLedgerCard
                              reservation={entry.item}
                              status={entry.status}
                              archived
                            />
                          )}
                        </li>
                      ))}
                    </ul>
                  )}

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
          )}
        </div>
      )}
    </AuthenticatedShell>
  );
}
