"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Badge,
  Breadcrumbs,
  Button,
  ButtonLink,
  EmptyState,
  FlightRoute,
  Heading,
  SegmentedControl,
  SkeletonBlock,
  useToast,
} from "@/components/ui";
import { ApiError } from "@/lib/api";
import {
  getMyFlightBooking,
  selectFlightSeats,
  type FlightBookingItem,
  type SeatSelection,
} from "@/lib/api/flight-bookings";
import { getFlightDetails, type FlightDetailsSeat } from "@/lib/api/flights";
import { formatDuration } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { FlightBookingUnavailable, FlightBookingsSkeleton } from "./FlightBookingStates";
import { SeatLegend, SeatMap, seatCode } from "./SeatMap";
import {
  bookingStatus,
  errorCopy,
  hasDeparted,
  holdSecondsLeft,
  isInfant,
  isNotFound,
  passengerTypeLabel,
  referenceLabel,
  routeTitle,
  seatFor,
  segmentEndpoints,
  segmentLabel,
} from "./flight-booking-helpers";

export interface SeatSelectionViewProps {
  bookingId: string;
  initialBooking: FlightBookingItem | null;
}

/** segmentIndex → passengerIndex → seat code */
type Draft = Record<number, Record<number, string>>;

type MapState =
  | { kind: "loading" }
  | { kind: "ready"; seats: FlightDetailsSeat[] }
  | { kind: "error"; message: string };

const LOADING_MAP: MapState = { kind: "loading" };

function draftFrom(booking: FlightBookingItem): Draft {
  const draft: Draft = {};
  booking.segments.forEach((_, sIndex) => {
    draft[sIndex] = {};
    booking.passengers.forEach((passenger, pIndex) => {
      const seat = seatFor(passenger, sIndex);
      if (seat && !isInfant(passenger)) draft[sIndex][pIndex] = seat;
    });
  });
  return draft;
}

/**
 * Interactive seat selection (FLT-28, GEN-02, GEN-14 … GEN-17): pick a
 * passenger, pick a seat in the booked cabin, save every change in one
 * PATCH. A 409 means someone took a seat first — the map reloads.
 */
export function SeatSelectionView({ bookingId, initialBooking }: SeatSelectionViewProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [booking, setBooking] = useState<FlightBookingItem | null>(initialBooking);
  const [loadState, setLoadState] = useState<"ready" | "loading" | "not-found" | "error">(
    initialBooking ? "ready" : "loading",
  );
  const [reloadKey, setReloadKey] = useState(0);
  const [segmentIndex, setSegmentIndex] = useState(0);
  const [draft, setDraft] = useState<Draft>(() => (initialBooking ? draftFrom(initialBooking) : {}));
  const [activePassenger, setActivePassenger] = useState<number | null>(() =>
    initialBooking ? initialBooking.passengers.findIndex((p) => !isInfant(p)) : null,
  );
  const [maps, setMaps] = useState<Record<string, MapState>>({});
  const [mapReload, setMapReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  // Client load when SSR couldn't authenticate (ACC-10).
  useEffect(() => {
    if (initialBooking && reloadKey === 0) return;
    let active = true;
    getMyFlightBooking(bookingId)
      .then((result) => {
        if (!active) return;
        setBooking(result);
        setDraft(draftFrom(result));
        setActivePassenger(result.passengers.findIndex((p) => !isInfant(p)));
        setLoadState("ready");
      })
      .catch((err: unknown) => {
        if (active) setLoadState(isNotFound(err) ? "not-found" : "error");
      });
    return () => {
      active = false;
    };
  }, [bookingId, initialBooking, reloadKey]);

  const segment = booking?.segments[segmentIndex];
  const flightId = segment?.flightId;
  const cabinName = segment?.cabinName;
  const mapKey = flightId ? `${flightId}:${mapReload}` : null;

  // GET /api/flights/:id → cabins[].seats for the booked cabin.
  useEffect(() => {
    if (!flightId || !cabinName || !mapKey) return;
    let active = true;
    getFlightDetails(flightId, { cache: "no-store" })
      .then((flight) => {
        if (!active) return;
        const cabin = flight.cabins.find((c) => c.name === cabinName);
        setMaps((prev) => ({
          ...prev,
          [mapKey]: cabin
            ? { kind: "ready", seats: cabin.seats }
            : { kind: "error", message: `This flight no longer has a ${cabinName} cabin.` },
        }));
      })
      .catch((err: unknown) => {
        if (!active) return;
        setMaps((prev) => ({
          ...prev,
          [mapKey]: { kind: "error", message: errorCopy(err, "We couldn't load the seat map.") },
        }));
      });
    return () => {
      active = false;
    };
  }, [flightId, cabinName, mapKey]);

  const mapState: MapState = (mapKey && maps[mapKey]) || LOADING_MAP;

  const partySeats = useMemo(() => {
    if (!booking) return new Set<string>();
    return new Set(
      booking.passengers
        .map((p) => seatFor(p, segmentIndex))
        .filter((seat): seat is string => Boolean(seat)),
    );
  }, [booking, segmentIndex]);

  /** Seats the live map says are free right now (null until it loads). */
  const openSeats = useMemo(
    () =>
      mapState.kind === "ready"
        ? new Set(mapState.seats.filter((s) => s.availability === "available").map(seatCode))
        : null,
    [mapState],
  );

  /**
   * GEN-02: after a 409 the map reloads; a draft seat someone else took in the
   * meantime is dropped so it shows as occupied and the passenger as unseated.
   */
  const { segmentDraft, lostSeats } = useMemo(() => {
    const raw = draft[segmentIndex] ?? {};
    const kept: Record<number, string> = {};
    const lost: { passengerIndex: number; seat: string }[] = [];
    for (const [pIndex, seat] of Object.entries(raw)) {
      if (!openSeats || openSeats.has(seat) || partySeats.has(seat)) kept[Number(pIndex)] = seat;
      else lost.push({ passengerIndex: Number(pIndex), seat });
    }
    // Fall back to the seat the passenger still holds, unless a party member moved into it.
    const taken = new Set(Object.values(kept));
    for (const { passengerIndex } of lost) {
      const passenger = booking?.passengers[passengerIndex];
      const original = passenger ? seatFor(passenger, segmentIndex) : null;
      if (original && !taken.has(original)) {
        kept[passengerIndex] = original;
        taken.add(original);
      }
    }
    return { segmentDraft: kept, lostSeats: lost };
  }, [booking, draft, segmentIndex, openSeats, partySeats]);

  const assigned = useMemo(() => {
    const map = new Map<string, { label: string; short: string; active: boolean }>();
    if (!booking) return map;
    for (const [pIndex, seat] of Object.entries(segmentDraft)) {
      const index = Number(pIndex);
      map.set(seat, {
        label: booking.passengers[index]?.fullName ?? `Passenger ${index + 1}`,
        short: String(index + 1),
        active: index === activePassenger,
      });
    }
    return map;
  }, [booking, segmentDraft, activePassenger]);

  const changes = useMemo<SeatSelection[]>(() => {
    if (!booking) return [];
    const out: SeatSelection[] = [];
    const effective: Draft = { ...draft, [segmentIndex]: segmentDraft };
    for (const [sIndex, bySeat] of Object.entries(effective)) {
      for (const [pIndex, seat] of Object.entries(bySeat)) {
        const passenger = booking.passengers[Number(pIndex)];
        if (passenger && seatFor(passenger, Number(sIndex)) !== seat) {
          out.push({ segmentIndex: Number(sIndex), passengerIndex: Number(pIndex), seat });
        }
      }
    }
    return out;
  }, [booking, draft, segmentIndex, segmentDraft]);

  const onSelectSeat = useCallback(
    (seat: string) => {
      if (activePassenger === null || activePassenger < 0 || !booking) return;
      setSaveError(null);
      setDraft((prev) => {
        const current = { ...(prev[segmentIndex] ?? {}) };
        const holder = Object.entries(current).find(([, s]) => s === seat)?.[0];
        const mine = current[activePassenger];
        if (holder !== undefined && Number(holder) !== activePassenger) {
          // Swap with the party member sitting there.
          if (mine) current[Number(holder)] = mine;
          else delete current[Number(holder)];
        }
        current[activePassenger] = seat;
        return { ...prev, [segmentIndex]: current };
      });
      // Move on to the next seated passenger still without a seat.
      const nextUnseated = booking.passengers.findIndex(
        (p, i) => i !== activePassenger && !isInfant(p) && !(draft[segmentIndex] ?? {})[i],
      );
      if (nextUnseated >= 0) setActivePassenger(nextUnseated);
    },
    [activePassenger, booking, draft, segmentIndex],
  );

  const save = async () => {
    if (!booking || changes.length === 0) return;
    setSaving(true);
    setSaveError(null);
    try {
      await selectFlightSeats(booking.id, changes);
      router.push(`${ROUTES.flightBookingDetails(booking.id)}?notice=seats-saved`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // GEN-02: someone else got there first — show the live map again.
        setMapReload((n) => n + 1);
        const message = errorCopy(err, "One of those seats was just taken. Please pick another.");
        setSaveError(message);
        toast(message);
      } else {
        setSaveError(errorCopy(err, "We couldn't save your seats. Please try again."));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="Select seats">
      {() => {
        if (loadState === "loading") return <FlightBookingsSkeleton rows={2} />;
        if (loadState !== "ready" || !booking || !segment) {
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
        const holdLeft = holdSecondsLeft(booking.holdExpiresAt, now);
        const statusOk =
          status === "Confirmed" || (status === "Pending Payment" && (holdLeft ?? 0) > 0);
        const departed = hasDeparted(segment, now);
        const editable = statusOk && !departed;
        const detailHref = ROUTES.flightBookingDetails(booking.id);
        const ends = segmentEndpoints(segment);

        const readOnlyReason = !statusOk
          ? `Seats can only be chosen on a confirmed booking or while a payment hold is active. This booking is ${status.toLowerCase()}.`
          : departed
            ? `The ${segmentLabel(segmentIndex).toLowerCase()} flight has already departed, so its seats can't be changed.`
            : null;

        return (
          <div className="app-container bookings-page fb-page">
            <Breadcrumbs
              items={[
                { label: "My flights", href: ROUTES.myFlightBookings },
                { label: referenceLabel(booking), href: detailHref },
                { label: "Seats" },
              ]}
            />

            <header className="bookings-masthead">
              <div className="bookings-masthead-copy">
                <p className="eyebrow m-0">Seat selection · {segment.cabinName}</p>
                <Heading as="h1">{routeTitle(booking)}</Heading>
              </div>
              <ButtonLink href={detailHref} variant="secondary" size="sm">
                Back to booking
              </ButtonLink>
            </header>

            {booking.segments.length > 1 && (
              <SegmentedControl<string>
                name="seat-segment"
                label="Flight"
                options={booking.segments.map((s, i) => ({
                  value: String(i),
                  label: `${segmentLabel(i)} · ${s.departure.iataCode} → ${s.arrival.iataCode}`,
                }))}
                value={String(segmentIndex)}
                onChange={(value) => setSegmentIndex(Number(value))}
              />
            )}

            <div className="fb-leg-summary">
              <p className="fb-leg-meta">
                <span className="fb-leg-label">{segmentLabel(segmentIndex)}</span>
                <span>{ends.dateLabel}</span>
                <span>
                  {segment.airlineName} {segment.flightNumber}
                </span>
              </p>
              <FlightRoute
                departure={ends.departure}
                arrival={ends.arrival}
                duration={formatDuration(segment.departure.timestamp, segment.arrival.timestamp)}
                stopsLabel="Direct"
              />
            </div>

            {readOnlyReason && (
              <p className="fb-alert" role="status">
                {readOnlyReason}
              </p>
            )}

            <div className="fb-seat-layout">
              <section className="booking-dossier-card fb-passenger-panel" aria-labelledby="seat-passengers">
                <h2 id="seat-passengers" className="booking-dossier-heading">
                  Passengers
                </h2>
                <ul className="fb-passenger-picker" role="radiogroup" aria-label="Passenger to seat">
                  {booking.passengers.map((passenger, pIndex) => {
                    const infant = isInfant(passenger);
                    const draftSeat = segmentDraft[pIndex];
                    const changed = draftSeat && draftSeat !== seatFor(passenger, segmentIndex);
                    const selected = pIndex === activePassenger;
                    return (
                      <li key={`${passenger.passportNumber}-${pIndex}`}>
                        {infant ? (
                          <div className="fb-passenger-option" data-disabled="true">
                            <span className="fb-passenger-number" aria-hidden="true">
                              {pIndex + 1}
                            </span>
                            <span className="fb-passenger-text">
                              <span className="flight-passenger-name">{passenger.fullName}</span>
                              <span className="flight-passenger-meta">Lap infant — no seat assigned</span>
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            className="fb-passenger-option"
                            disabled={!editable}
                            onClick={() => setActivePassenger(pIndex)}
                          >
                            <span className="fb-passenger-number" aria-hidden="true">
                              {pIndex + 1}
                            </span>
                            <span className="fb-passenger-text">
                              <span className="flight-passenger-name">{passenger.fullName}</span>
                              <span className="flight-passenger-meta">
                                {passengerTypeLabel(passenger.type)}
                              </span>
                            </span>
                            <span className="fb-passenger-seat">
                              {draftSeat ?? "Unassigned"}
                              {changed && <Badge tone="accent">New</Badge>}
                            </span>
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>

                {lostSeats.length > 0 && (
                  <p className="bookings-error-copy" role="alert">
                    {lostSeats
                      .map(
                        (l) =>
                          `${l.seat} was just taken by another traveller. Choose a different seat for ${booking.passengers[l.passengerIndex]?.fullName ?? "this passenger"}.`,
                      )
                      .join(" ")}
                  </p>
                )}
                {saveError && lostSeats.length === 0 && (
                  <p className="bookings-error-copy" role="alert">
                    {saveError}
                  </p>
                )}

                <div className="fb-seat-actions">
                  <Button
                    type="button"
                    variant="primary"
                    disabled={!editable || changes.length === 0}
                    status={saving ? "pending" : "idle"}
                    pendingLabel="Saving seats…"
                    onClick={() => void save()}
                  >
                    {changes.length > 1 ? `Save ${changes.length} seats` : "Save seat"}
                  </Button>
                  {changes.length > 0 && !saving && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setDraft(draftFrom(booking));
                        setSaveError(null);
                      }}
                    >
                      Undo changes
                    </Button>
                  )}
                  <Link href={detailHref} className="booking-inline-link">
                    Back to booking
                  </Link>
                </div>
              </section>

              <section className="booking-dossier-card fb-map-panel" aria-labelledby="seat-map-heading">
                <div className="fb-section-head">
                  <h2 id="seat-map-heading" className="booking-dossier-heading">
                    {segment.cabinName} cabin
                  </h2>
                  <SeatLegend />
                </div>
                {mapState.kind === "loading" ? (
                  <SkeletonBlock className="fb-seatmap-skeleton" />
                ) : mapState.kind === "error" ? (
                  <EmptyState
                    mark="!"
                    title="Seat map unavailable"
                    description={mapState.message}
                    action={
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setMapReload((n) => n + 1)}
                      >
                        Try again
                      </Button>
                    }
                  />
                ) : (
                  <SeatMap
                    seats={mapState.seats}
                    partySeats={partySeats}
                    assigned={assigned}
                    disabled={!editable || activePassenger === null || activePassenger < 0}
                    onSelect={onSelectSeat}
                    caption={`${segment.cabinName} seat map, ${segmentLabel(segmentIndex).toLowerCase()} flight ${segment.flightNumber}`}
                  />
                )}
              </section>
            </div>
          </div>
        );
      }}
    </AuthenticatedShell>
  );
}
