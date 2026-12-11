"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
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
import { SeatLegend, SeatMap, seatCode, type SeatAssignment } from "./SeatMap";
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

type Draft = Record<number, Record<number, string>>;

interface MapStateLoading {
  kind: "loading";
}

interface MapStateReady {
  kind: "ready";
  seats: FlightDetailsSeat[];
}

interface MapStateError {
  kind: "error";
  message: string;
}

type MapState = MapStateLoading | MapStateReady | MapStateError;

interface LostSeat {
  passengerIndex: number;
  seat: string;
}

const LOADING_MAP: MapState = { kind: "loading" };

function draftFrom(booking: FlightBookingItem): Draft {
  const draft: Draft = {};
  booking.segments.forEach((_, sIndex) => {
    draft[sIndex] = {};
    booking.passengers.forEach((passenger, pIndex) => {
      const seat = seatFor(passenger, sIndex);
      if (seat && !isInfant(passenger)) {
        draft[sIndex][pIndex] = seat;
      }
    });
  });
  return draft;
}

export function SeatSelectionView({ bookingId, initialBooking }: SeatSelectionViewProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [booking, setBooking] = useState<FlightBookingItem | null>(initialBooking);
  const [loadState, setLoadState] = useState<"ready" | "loading" | "not-found" | "error">(() => {
    if (initialBooking) {
      return "ready";
    }
    return "loading";
  });
  const [reloadKey, setReloadKey] = useState(0);
  const [segmentIndex, setSegmentIndex] = useState(0);
  const [draft, setDraft] = useState<Draft>(() => {
    if (initialBooking) {
      return draftFrom(initialBooking);
    }
    return {};
  });
  const [activePassenger, setActivePassenger] = useState<number | null>(() => {
    if (initialBooking) {
      return initialBooking.passengers.findIndex((p) => !isInfant(p));
    }
    return null;
  });
  const [maps, setMaps] = useState<Record<string, MapState>>({});
  const [mapReload, setMapReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const passengerButtonRefs = useRef<Record<number, HTMLButtonElement | null>>({});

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
        setDraft(draftFrom(result));
        setActivePassenger(result.passengers.findIndex((p) => !isInfant(p)));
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

  const segment = booking?.segments[segmentIndex];
  const flightId = segment?.flightId;
  const cabinName = segment?.cabinName;
  let mapKey: string | null = null;
  if (flightId) {
    mapKey = `${flightId}:${mapReload}`;
  }

  useEffect(() => {
    if (!flightId || !cabinName || !mapKey) {
      return;
    }
    let active = true;
    getFlightDetails(flightId, { cache: "no-store" })
      .then((flight) => {
        if (!active) {
          return;
        }
        const cabin = flight.cabins.find((c) => c.name === cabinName);
        let nextMapState: MapState;
        if (cabin) {
          nextMapState = { kind: "ready", seats: cabin.seats };
        } else {
          nextMapState = { kind: "error", message: `This flight no longer has a ${cabinName} cabin.` };
        }
        setMaps((prev) => ({
          ...prev,
          [mapKey]: nextMapState,
        }));
      })
      .catch((err: unknown) => {
        if (!active) {
          return;
        }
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
    if (!booking) {
      return new Set<string>();
    }
    return new Set(
      booking.passengers
        .map((p) => seatFor(p, segmentIndex))
        .filter((seat): seat is string => Boolean(seat)),
    );
  }, [booking, segmentIndex]);

  const openSeats = useMemo(() => {
    if (mapState.kind === "ready") {
      return new Set(mapState.seats.filter((s) => s.availability === "available").map(seatCode));
    }
    return null;
  }, [mapState]);

  const { segmentDraft, lostSeats } = useMemo(() => {
    const raw = draft[segmentIndex] ?? {};
    const kept: Record<number, string> = {};
    const lost: LostSeat[] = [];
    for (const [pIndex, seat] of Object.entries(raw)) {
      if (!openSeats || openSeats.has(seat) || partySeats.has(seat)) {
        kept[Number(pIndex)] = seat;
      }
      else {
        lost.push({ passengerIndex: Number(pIndex), seat });
      }
    }
    const taken = new Set(Object.values(kept));
    for (const { passengerIndex } of lost) {
      const passenger = booking?.passengers[passengerIndex];
      let original: string | null = null;
      if (passenger) {
        original = seatFor(passenger, segmentIndex);
      }
      if (original && !taken.has(original)) {
        kept[passengerIndex] = original;
        taken.add(original);
      }
    }
    return { segmentDraft: kept, lostSeats: lost };
  }, [booking, draft, segmentIndex, openSeats, partySeats]);

  const assigned = useMemo(() => {
    const map = new Map<string, SeatAssignment>();
    if (!booking) {
      return map;
    }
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
    if (!booking) {
      return [];
    }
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
      if (activePassenger === null || activePassenger < 0 || !booking) {
        return;
      }
      setSaveError(null);
      const nextSegmentMap = { ...(draft[segmentIndex] ?? {}) };
      const holder = Object.entries(nextSegmentMap).find(([, s]) => s === seat)?.[0];
      const mine = nextSegmentMap[activePassenger];
      if (holder !== undefined && Number(holder) !== activePassenger) {
        if (mine) {
          nextSegmentMap[Number(holder)] = mine;
        } else {
          delete nextSegmentMap[Number(holder)];
        }
      }
      nextSegmentMap[activePassenger] = seat;
      setDraft((prev) => ({ ...prev, [segmentIndex]: nextSegmentMap }));
      const nextUnseated = booking.passengers.findIndex(
        (p, i) => i !== activePassenger && !isInfant(p) && !nextSegmentMap[i],
      );
      if (nextUnseated >= 0) {
        setActivePassenger(nextUnseated);
      }
    },
    [activePassenger, booking, draft, segmentIndex],
  );

  const save = async () => {
    if (!booking || changes.length === 0) {
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await selectFlightSeats(booking.id, changes);
      router.push(`${ROUTES.flightBookingDetails(booking.id)}?notice=seats-saved`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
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
        if (loadState === "loading") {
          return <FlightBookingsSkeleton rows={2} />;
        }
        if (loadState !== "ready" || !booking || !segment) {
          let unavailableKind: "error" | "not-found" = "not-found";
          if (loadState === "error") {
            unavailableKind = "error";
          }
          return (
            <FlightBookingUnavailable
              kind={unavailableKind}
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

        let readOnlyReason: string | null = null;
        if (!statusOk) {
          readOnlyReason = `Seats can only be chosen on a confirmed booking or while a payment hold is active. This booking is ${status.toLowerCase()}.`;
        } else if (departed) {
          readOnlyReason = `The ${segmentLabel(segmentIndex).toLowerCase()} flight has already departed, so its seats can't be changed.`;
        }

        let saveButtonStatus: "pending" | "idle" = "idle";
        if (saving) {
          saveButtonStatus = "pending";
        }

        let saveButtonLabel = "Save seat";
        if (changes.length > 1) {
          saveButtonLabel = `Save ${changes.length} seats`;
        }

        let mapContent: ReactNode;
        if (mapState.kind === "loading") {
          mapContent = <SkeletonBlock className="fb-seatmap-skeleton" />;
        } else if (mapState.kind === "error") {
          mapContent = (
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
          );
        } else {
          mapContent = (
            <SeatMap
              seats={mapState.seats}
              partySeats={partySeats}
              assigned={assigned}
              disabled={!editable || activePassenger === null || activePassenger < 0}
              onSelect={onSelectSeat}
              caption={`${segment.cabinName} seat map, ${segmentLabel(segmentIndex).toLowerCase()} flight ${segment.flightNumber}`}
            />
          );
        }

        const seatedPassengerIndexes: number[] = [];
        booking.passengers.forEach((passenger, index) => {
          if (!isInfant(passenger)) {
            seatedPassengerIndexes.push(index);
          }
        });

        let tabStopPassenger = activePassenger;
        if (tabStopPassenger === null || !seatedPassengerIndexes.includes(tabStopPassenger)) {
          tabStopPassenger = seatedPassengerIndexes[0] ?? null;
        }

        const handlePassengerKeyDown = (
          event: KeyboardEvent<HTMLButtonElement>,
          currentIndex: number,
        ) => {
          if (!editable || seatedPassengerIndexes.length === 0) {
            return;
          }
          const currentPos = seatedPassengerIndexes.indexOf(currentIndex);
          if (currentPos < 0) {
            return;
          }
          let nextPos: number | null = null;
          if (event.key === "ArrowDown" || event.key === "ArrowRight") {
            nextPos = (currentPos + 1) % seatedPassengerIndexes.length;
          } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
            nextPos = (currentPos - 1 + seatedPassengerIndexes.length) % seatedPassengerIndexes.length;
          } else if (event.key === "Home") {
            nextPos = 0;
          } else if (event.key === "End") {
            nextPos = seatedPassengerIndexes.length - 1;
          }
          if (nextPos === null) {
            return;
          }
          event.preventDefault();
          const targetIndex = seatedPassengerIndexes[nextPos];
          setActivePassenger(targetIndex);
          passengerButtonRefs.current[targetIndex]?.focus();
        };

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
                    let radioTabIndex = -1;
                    if (pIndex === tabStopPassenger) {
                      radioTabIndex = 0;
                    }
                    let passengerControl: ReactNode;
                    if (infant) {
                      passengerControl = (
                        <div className="fb-passenger-option" data-disabled="true">
                          <span className="fb-passenger-number" aria-hidden="true">
                            {pIndex + 1}
                          </span>
                          <span className="fb-passenger-text">
                            <span className="flight-passenger-name">{passenger.fullName}</span>
                            <span className="flight-passenger-meta">Lap infant — no seat assigned</span>
                          </span>
                        </div>
                      );
                    } else {
                      passengerControl = (
                        <button
                          ref={(node) => {
                            passengerButtonRefs.current[pIndex] = node;
                          }}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          tabIndex={radioTabIndex}
                          className="fb-passenger-option"
                          disabled={!editable}
                          onClick={() => setActivePassenger(pIndex)}
                          onKeyDown={(event) => handlePassengerKeyDown(event, pIndex)}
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
                      );
                    }
                    return (
                      <li role="none" key={`${passenger.passportNumber}-${pIndex}`}>
                        {passengerControl}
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
                    status={saveButtonStatus}
                    pendingLabel="Saving seats…"
                    onClick={() => void save()}
                  >
                    {saveButtonLabel}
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
                {mapContent}
              </section>
            </div>
          </div>
        );
      }}
    </AuthenticatedShell>
  );
}
