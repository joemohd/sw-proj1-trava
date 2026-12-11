"use client";

import Link from "next/link";
import { buildHotelSearchHref, parseHotelSearchParams } from "@/lib/hotels/search-params";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  Button,
  ChoiceCard,
  DatePicker,
  EmptyState,
  FieldError,
  LinkButton,
  Select,
  useToast,
} from "@/components/ui";
import { PartyStepper } from "@/components/search/PartyPopover";
import "@/components/search/trip-search.css";
import {
  ApiError,
  createHotelBooking,
  getCurrentUser,
  type AvailableHotelRoomWithTotal,
  type AvailableRoomsResponse,
} from "@/lib/api";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { formatCents, formatShortDateUtc } from "@/lib/format";
import {
  guestsInRoom,
  hasSelectionErrors,
  MAX_CHILD_AGE,
  toBookingPayload,
  validateSelection,
  type RoomGuests,
  type RoomSelection,
} from "@/lib/hotels/booking";
import { todayIsoUtc, validateStayDates, type StayErrors } from "@/lib/hotels/stay";
import { authHref, loginWithNext, ROUTES } from "@/lib/routes";

export interface StayDateRange {
  checkIn: string;
  checkOut: string;
}

export interface RequestedParty {
  guests?: number;
  rooms?: number;
}

export interface RoomBookingProps {
  hotelId: string;
  hotelName: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  stay: StayDateRange | null;
  initialDates: StayDateRange;
  initialStayErrors: StayErrors;
  requested: RequestedParty;
  availability: AvailableRoomsResponse | null;
  availabilityError: string | null;
}

type BannerKind = "verify" | "conflict" | "error";

interface Banner {
  kind: BannerKind;
  message: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function nextDayIso(iso: string): string {
  const parsed = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed)) {
    return iso;
  }
  return new Date(parsed + DAY_MS).toISOString().slice(0, 10);
}

function pluralize(count: number, singular: string, plural: string): string {
  if (count === 1) {
    return singular;
  }
  return plural;
}

const CHILD_AGE_OPTIONS = Array.from({ length: MAX_CHILD_AGE + 1 }, (_, age) => {
  let label: string;
  if (age === 0) {
    label = "Under 1";
  } else {
    label = `${age} ${pluralize(age, "year", "years")}`;
  }
  return {
    value: String(age),
    label,
  };
});

const UNSET_AGE = -1;
const ROOM_DRAFT_KEY = "trava:hotel-room-draft";
const ROOM_DRAFT_TTL_MS = 30 * 60_000;

type RoomDraft = { path: string; expiresAt: number; selection: RoomSelection };

function rememberRoomDraft(path: string, selection: RoomSelection) {
  try {
    const draft: RoomDraft = { path, selection, expiresAt: Date.now() + ROOM_DRAFT_TTL_MS };
    window.sessionStorage.setItem(ROOM_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // The page remains usable without tab storage.
  }
}

function roomTitle(room: AvailableHotelRoomWithTotal) {
  if (room.type) {
    return `${room.type} · Room ${room.number}`;
  }
  return `Room ${room.number}`;
}

export function RoomBooking({
  hotelId,
  hotelName,
  checkInTime,
  checkOutTime,
  stay,
  initialDates,
  initialStayErrors,
  requested,
  availability,
  availabilityError,
}: RoomBookingProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  let searchCriteria = Object.fromEntries(searchParams.entries());
  const originalSearch = searchParams.get("search");
  if (originalSearch) {
    searchCriteria = Object.fromEntries(new URLSearchParams(originalSearch));
  }
  const backToSearch = buildHotelSearchHref(parseHotelSearchParams(searchCriteria));
  const cachedUser = useCachedAuthUser();
  const { toast } = useToast();
  const today = todayIsoUtc();

  const [checkIn, setCheckIn] = useState(initialDates.checkIn);
  const [checkOut, setCheckOut] = useState(initialDates.checkOut);
  const [dateErrors, setDateErrors] = useState<StayErrors>(initialStayErrors);
  const [rawSelection, setRawSelection] = useState<RoomSelection>({});
  const [submitted, setSubmitted] = useState(false);
  const [reserving, setReserving] = useState(false);
  const [banner, setBanner] = useState<Banner | null>(null);

  const rooms = availability?.rooms ?? [];
  const nights = availability?.nights ?? 0;
  const selection: RoomSelection = Object.fromEntries(
    Object.entries(rawSelection).filter(([id]) => rooms.some((room) => room.id === id)),
  );
  const selectedRooms = rooms.filter((room) => selection[room.id]);
  const errors = validateSelection(selection, rooms);
  const showErrors = submitted;
  const total = selectedRooms.reduce((sum, room) => sum + room.totalStayPrice, 0);
  const totals = Object.values(selection).reduce(
    (acc, guests) => {
      let adultCount = 0;
      if (Number.isFinite(guests.adults) && guests.adults > 0) {
        adultCount = guests.adults;
      }
      return {
        adults: acc.adults + adultCount,
        children: acc.children + guests.childAges.length,
      };
    },
    { adults: 0, children: 0 },
  );

  const currentPath = (() => {
    const query = searchParams.toString();
    return `${pathname}${query ? `?${query}` : ""}`;
  })();

  // Guest input only, not identity/payment data. One tab, one return, no URL exposure.
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(ROOM_DRAFT_KEY);
      const draft = raw ? JSON.parse(raw) as RoomDraft : null;
      if (!draft) return;
      if (draft.expiresAt <= Date.now()) {
        window.sessionStorage.removeItem(ROOM_DRAFT_KEY);
      } else if (draft.path === currentPath) {
        const frame = window.requestAnimationFrame(() => {
          setRawSelection((existing) => Object.keys(existing).length ? existing : draft.selection);
          try {
            window.sessionStorage.removeItem(ROOM_DRAFT_KEY);
          } catch {
            // Storage may be disabled.
          }
        });
        return () => window.cancelAnimationFrame(frame);
      }
    } catch {
      // The page remains usable without tab storage.
    }
  }, [currentPath]);

  const rememberSelection = () => rememberRoomDraft(currentPath, selection);

  const handleDatesSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validateStayDates(checkIn, checkOut, today);
    setDateErrors(nextErrors);
    if (nextErrors.checkIn || nextErrors.checkOut) {
      return;
    }
    router.replace(
      ROUTES.hotel(hotelId, {
        checkIn,
        checkOut,
        guests: requested.guests,
        rooms: requested.rooms,
        search: searchParams.get("search") ?? undefined,
      }),
      { scroll: false },
    );
  };

  const updateRoom = (roomId: string, update: (guests: RoomGuests) => RoomGuests) => {
    setRawSelection((prev) => {
      if (prev[roomId]) {
        return { ...prev, [roomId]: update(prev[roomId]) };
      }
      return prev;
    });
  };

  const toggleRoom = (roomId: string, checked: boolean) => {
    setBanner(null);
    setRawSelection((prev) => {
      const next = { ...prev };
      if (checked) {
        next[roomId] = { adults: 1, childAges: [] };
      } else {
        delete next[roomId];
      }
      return next;
    });
  };

  const handleReserve = async () => {
    setSubmitted(true);
    setBanner(null);
    if (!stay || hasSelectionErrors(errors) || reserving) {
      return;
    }

    setReserving(true);
    try {
      // The cached session may not be loaded yet; confirm before redirecting.
      const user = cachedUser ?? (await getCurrentUser());
      if (!user) {
        rememberSelection();
        router.push(loginWithNext(currentPath));
        return;
      }
      const booking = await createHotelBooking(
        toBookingPayload(hotelId, stay.checkIn, stay.checkOut, selection),
      );
      toast(`Rooms held for 10 minutes at ${hotelName}`);
      router.push(ROUTES.hotelBookingPay(booking.id));
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          rememberSelection();
          router.push(loginWithNext(currentPath));
          return;
        }
        const message = error.messages.join(" ");
        if (error.status === 403) {
          if (/verify/i.test(message)) {
            setBanner({ kind: "verify", message });
          } else {
            setBanner({ kind: "error", message: "Only traveler accounts can book rooms." });
          }
          return;
        }
        if (error.status === 409 || error.status === 404) {
          setSubmitted(false);
          setBanner({
            kind: "conflict",
            message: `${message || "One of your rooms is no longer available."} We've refreshed the list of free rooms.`,
          });
          router.refresh();
          return;
        }
        let errorMessage = message;
        if (error.status >= 500 || !message) {
          errorMessage =
            "We couldn't hold these rooms because of a problem on our side. Please try again.";
        }
        setBanner({
          kind: "error",
          message: errorMessage,
        });
        return;
      }
      setBanner({ kind: "error", message: "We couldn't reach the server. Please try again." });
    } finally {
      setReserving(false);
    }
  };

  let staySubmitLabel = "Check availability";
  if (stay) {
    staySubmitLabel = "Update dates";
  }

  let roomsContent: ReactNode;
  if (!stay) {
    roomsContent = (
      <EmptyState
        className="hotel-results-empty"
        title="Choose your dates"
        description="Pick check-in and check-out dates to see which rooms are free and what your stay costs."
      />
    );
  } else if (availabilityError) {
    roomsContent = (
      <div className="hotel-error-panel" role="alert">
        <p className="hotel-error-title">We couldn&apos;t load rooms</p>
        <p className="hotel-error-copy">{availabilityError}</p>
        <Button type="button" variant="secondary" size="sm" onClick={() => router.refresh()}>
          Try again
        </Button>
      </div>
    );
  } else if (rooms.length === 0) {
    roomsContent = (
      <EmptyState
        className="hotel-results-empty"
        title="No rooms free for these dates"
        description="Try other dates, or search for another hotel nearby."
        action={
          <Link href={backToSearch} className="hotel-text-link">
            Back to search
          </Link>
        }
      />
    );
  } else {
    let requestedGuestsText = "";
    if (requested.guests) {
      requestedGuestsText = ` · you searched for ${requested.guests} ${pluralize(requested.guests, "guest", "guests")}`;
    }

    let requestedRoomsText = "";
    if (requested.rooms && requested.rooms > 1) {
      requestedRoomsText = ` in ${requested.rooms} rooms`;
    }

    roomsContent = (
      <>
        <p className="hotel-rooms-meta">
          {formatShortDateUtc(stay.checkIn)} – {formatShortDateUtc(stay.checkOut)} · {nights}{" "}
          {pluralize(nights, "night", "nights")}
          {requestedGuestsText}
          {requestedRoomsText}
        </p>
        <ul className="hotel-room-list" aria-label="Free rooms">
          {rooms.map((room) => {
            const guests = selection[room.id];
            let roomError: string | undefined;
            if (showErrors) {
              roomError = errors.rooms[room.id];
            }
            let roomClassName = "hotel-room";
            if (guests) {
              roomClassName = "hotel-room is-selected";
            }
            return (
              <li key={room.id} className={roomClassName}>
                <ChoiceCard
                  type="checkbox"
                  containerClassName="hotel-room-choice"
                  checked={Boolean(guests)}
                  onChange={(event) => toggleRoom(room.id, event.target.checked)}
                  title={roomTitle(room)}
                  description={
                    <>
                      <span className="hotel-room-facts">
                        {room.bedCount} {pluralize(room.bedCount, "bed", "beds")} · sleeps {room.maxOccupancy}
                      </span>
                      <span className="hotel-room-price">
                        <span className="hotel-price-amount">{formatCents(room.pricePerNight)}</span>
                        <span className="hotel-price-unit"> / night · </span>
                        {formatCents(room.totalStayPrice)} for {nights}{" "}
                        {pluralize(nights, "night", "nights")}
                      </span>
                    </>
                  }
                />
                {guests && (
                  <RoomGuestsEditor
                    roomId={room.id}
                    maxOccupancy={room.maxOccupancy}
                    guests={guests}
                    error={roomError}
                    onChange={(update) => updateRoom(room.id, update)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </>
    );
  }

  let selectedRoomsContent: ReactNode;
  if (selectedRooms.length === 0) {
    selectedRoomsContent = (
      <p className="hotel-summary-empty">Select one or more rooms to see your total.</p>
    );
  } else {
    selectedRoomsContent = (
      <ul className="hotel-summary-rooms">
        {selectedRooms.map((room) => {
          const guests = selection[room.id];
          let childrenSummary = "";
          if (guests.childAges.length > 0) {
            childrenSummary = `, ${guests.childAges.length} ${pluralize(guests.childAges.length, "child", "children")}`;
          }
          return (
            <li key={room.id}>
              <span>
                Room {room.number}
                <span className="hotel-summary-guests">
                  {" "}
                  · {guests.adults} {pluralize(guests.adults, "adult", "adults")}
                  {childrenSummary}
                </span>
              </span>
              <span className="hotel-summary-amount">{formatCents(room.totalStayPrice)}</span>
            </li>
          );
        })}
      </ul>
    );
  }

  let guestsSummary = "—";
  if (selectedRooms.length > 0) {
    let childrenTotalText = "";
    if (totals.children > 0) {
      childrenTotalText = `, ${totals.children} ${pluralize(totals.children, "child", "children")}`;
    }
    guestsSummary = `${totals.adults} ${pluralize(totals.adults, "adult", "adults")}${childrenTotalText}`;
  }

  let reserveStatus: "pending" | "idle" = "idle";
  if (reserving) {
    reserveStatus = "pending";
  }

  return (
    <section className="hotel-booking" id="rooms" aria-labelledby="hotel-rooms-heading">
      <div className="hotel-booking-main">
        <h2 id="hotel-rooms-heading" className="hotel-section-title">
          Rooms for your stay
        </h2>

        <form className="hotel-stay-form" onSubmit={handleDatesSubmit} noValidate aria-label="Stay dates">
          <DatePicker
            label="Check-in"
            placeholder="Add date"
            min={today}
            value={checkIn}
            rangeStart={checkIn}
            rangeEnd={checkOut}
            onChange={(value) => {
              setCheckIn(value);
              setDateErrors((prev) => ({ ...prev, checkIn: undefined }));
              if (checkOut && value && checkOut <= value) {
                setCheckOut("");
              }
            }}
            error={dateErrors.checkIn}
          />
          <DatePicker
            label="Check-out"
            placeholder="Add date"
            min={nextDayIso(checkIn || today)}
            value={checkOut}
            rangeStart={checkIn}
            rangeEnd={checkOut}
            onChange={(value) => {
              setCheckOut(value);
              setDateErrors((prev) => ({ ...prev, checkOut: undefined }));
            }}
            error={dateErrors.checkOut}
            align="end"
          />
          <Button type="submit" variant="secondary" className="hotel-stay-submit">
            {staySubmitLabel}
          </Button>
        </form>

        {roomsContent}
      </div>

      {stay && rooms.length > 0 && (
        <aside className="hotel-summary receipt-paper" aria-label="Reservation summary">
          <h2 className="hotel-section-label">Your reservation</h2>
          {selectedRoomsContent}
          <dl className="hotel-summary-facts receipt-ledger">
            <div>
              <dt>Dates</dt>
              <dd>
                {formatShortDateUtc(stay.checkIn)} – {formatShortDateUtc(stay.checkOut)}
              </dd>
            </div>
            <div>
              <dt>Check-in / out</dt>
              <dd>
                {checkInTime ?? "—"} / {checkOutTime ?? "—"}
              </dd>
            </div>
            <div>
              <dt>Nights</dt>
              <dd>{nights}</dd>
            </div>
            <div>
              <dt>Guests</dt>
              <dd>{guestsSummary}</dd>
            </div>
          </dl>
          <p className="hotel-summary-total receipt-total" aria-live="polite">
            <span>Total</span>
            <span className="hotel-summary-total-amount">{formatCents(total)}</span>
          </p>

          {showErrors && errors.form && <FieldError message={errors.form} />}
          {showErrors && !errors.form && hasSelectionErrors(errors) && (
            <FieldError message="Fix the highlighted rooms to continue." />
          )}
          {banner && <BookingBanner banner={banner} returnPath={currentPath} onVerify={rememberSelection} />}

          <Button
            type="button"
            variant="primary"
            className="hotel-reserve-button"
            onClick={handleReserve}
            status={reserveStatus}
            pendingLabel="Holding rooms…"
          >
            Reserve &amp; proceed to payment
          </Button>
          <p className="hotel-summary-note">
            We hold your rooms for 10 minutes while you pay. Nothing is charged yet.
          </p>
        </aside>
      )}
    </section>
  );
}

interface BookingBannerProps {
  banner: Banner;
  returnPath: string;
  onVerify: () => void;
}

function BookingBanner({ banner, returnPath, onVerify }: BookingBannerProps) {
  return (
    <div className={`hotel-banner hotel-banner-${banner.kind}`} role="alert">
      <p className="hotel-banner-copy">{banner.message}</p>
      {banner.kind === "verify" && (
        <LinkButton href={authHref(ROUTES.verifyEmail, returnPath)} onClick={onVerify}>Verify your email</LinkButton>
      )}
    </div>
  );
}

interface RoomGuestsEditorProps {
  roomId: string;
  maxOccupancy: number;
  guests: RoomGuests;
  error?: string;
  onChange: (update: (guests: RoomGuests) => RoomGuests) => void;
}

function RoomGuestsEditor({ roomId, maxOccupancy, guests, error, onChange }: RoomGuestsEditorProps) {
  const errorId = `room-${roomId}-error`;
  let safeAdults = 0;
  if (Number.isFinite(guests.adults) && guests.adults >= 0) {
    safeAdults = guests.adults;
  }
  const maxAdults = Math.max(0, maxOccupancy - guests.childAges.length);
  const atCapacity = guestsInRoom({ adults: safeAdults, childAges: guests.childAges }) >= maxOccupancy;
  const childrenRef = useRef<HTMLDivElement>(null);
  const childCount = guests.childAges.length;
  const prevChildCount = useRef(childCount);

  useEffect(() => {
    const previous = prevChildCount.current;
    prevChildCount.current = childCount;
    if (childCount === previous) {
      return;
    }
    let target = "button[data-add-child]";
    if (childCount > previous) {
      target = ".hotel-child-row:last-child select";
    }
    childrenRef.current?.querySelector<HTMLElement>(target)?.focus();
  }, [childCount]);

  let errorDescribedBy: string | undefined;
  let ariaInvalid: boolean | undefined;
  if (error) {
    errorDescribedBy = errorId;
    ariaInvalid = true;
  }

  return (
    <fieldset
      className="hotel-room-guests"
      aria-describedby={errorDescribedBy}
      aria-invalid={ariaInvalid}
    >
      <legend className="sr-only">Guests in this room</legend>
      <div className="hotel-room-adults">
        <PartyStepper
          label="Adults"
          hint={`Up to ${maxOccupancy} guests total`}
          value={safeAdults}
          min={0}
          max={maxAdults}
          onChange={(nextAdults) => {
            onChange((prev) => ({ ...prev, adults: nextAdults }));
          }}
        />
      </div>

      <div ref={childrenRef} className="hotel-room-children">
        <span className="field-label">Children</span>
        {guests.childAges.length === 0 && <p className="hotel-filters-note">No children in this room.</p>}
        <ul className="hotel-child-list">
          {guests.childAges.map((age, index) => {
            let selectValue = String(age);
            if (age < 0) {
              selectValue = "";
            }
            return (
              <li key={index} className="hotel-child-row">
                <Select
                  label={`Child ${index + 1} age`}
                  options={CHILD_AGE_OPTIONS}
                  placeholder="Choose age"
                  value={selectValue}
                  invalid={Boolean(error) && age < 0}
                  onChange={(event) => {
                    const nextAge = Number(event.target.value);
                    onChange((prev) => ({
                      ...prev,
                      childAges: prev.childAges.map((value, i) => {
                        if (i === index) {
                          return nextAge;
                        }
                        return value;
                      }),
                    }));
                  }}
                />
                <LinkButton
                  onClick={() =>
                    onChange((prev) => ({
                      ...prev,
                      childAges: prev.childAges.filter((_, i) => i !== index),
                    }))
                  }
                  aria-label={`Remove child ${index + 1}`}
                >
                  Remove
                </LinkButton>
              </li>
            );
          })}
        </ul>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={atCapacity}
          data-add-child
          onClick={() => onChange((prev) => ({ ...prev, childAges: [...prev.childAges, UNSET_AGE] }))}
        >
          Add a child
        </Button>
        {atCapacity && <p className="hotel-filters-note">This room is full ({maxOccupancy} guests max).</p>}
      </div>

      {error && <FieldError id={errorId} message={error} />}
    </fieldset>
  );
}
