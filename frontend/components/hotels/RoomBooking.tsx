"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Button,
  ChoiceCard,
  DatePicker,
  EmptyState,
  FieldError,
  Input,
  LinkButton,
  Select,
  useToast,
} from "@/components/ui";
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
  MAX_ADULTS_PER_ROOM,
  MAX_CHILD_AGE,
  toBookingPayload,
  validateSelection,
  type RoomGuests,
  type RoomSelection,
} from "@/lib/hotels/booking";
import { todayIsoUtc, validateStayDates, type StayErrors } from "@/lib/hotels/stay";
import { loginWithNext, ROUTES } from "@/lib/routes";

export interface RoomBookingProps {
  hotelId: string;
  hotelName: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  /** Valid stay from the URL, or null when dates are missing/invalid. */
  stay: { checkIn: string; checkOut: string } | null;
  /** Raw URL dates (possibly invalid) to prefill the pickers. */
  initialDates: { checkIn: string; checkOut: string };
  initialStayErrors: StayErrors;
  /** Party size carried from search, shown as a hint only. */
  requested: { guests?: number; rooms?: number };
  availability: AvailableRoomsResponse | null;
  availabilityError: string | null;
}

type Banner =
  | { kind: "verify"; message: string }
  | { kind: "conflict"; message: string }
  | { kind: "error"; message: string };

const CHILD_AGE_OPTIONS = Array.from({ length: MAX_CHILD_AGE + 1 }, (_, age) => ({
  value: String(age),
  label: age === 0 ? "Under 1" : `${age} ${age === 1 ? "year" : "years"}`,
}));

/** A child row whose age hasn't been chosen yet (fails validation until set). */
const UNSET_AGE = -1;

function roomTitle(room: AvailableHotelRoomWithTotal) {
  return room.type ? `${room.type} · Room ${room.number}` : `Room ${room.number}`;
}

/**
 * Stay dates, free rooms and multi-room selection with per-room guests
 * (HTL-15, HTL-16), a sticky summary, and the 10-minute hold via
 * POST /api/hotel-bookings (HTL-18). Guests go to login first (ACC-10).
 */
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
  // After a refresh (e.g. a 409), rooms that are no longer free drop out.
  const selection: RoomSelection = Object.fromEntries(
    Object.entries(rawSelection).filter(([id]) => rooms.some((room) => room.id === id)),
  );
  const selectedRooms = rooms.filter((room) => selection[room.id]);
  const errors = validateSelection(selection, rooms);
  const showErrors = submitted;
  const total = selectedRooms.reduce((sum, room) => sum + room.totalStayPrice, 0);
  const totals = Object.values(selection).reduce(
    (acc, guests) => ({ adults: acc.adults + guests.adults, children: acc.children + guests.childAges.length }),
    { adults: 0, children: 0 },
  );

  const currentPath = () => {
    const query = searchParams.toString();
    return `${pathname}${query ? `?${query}` : ""}`;
  };

  const handleDatesSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validateStayDates(checkIn, checkOut, today);
    setDateErrors(nextErrors);
    if (nextErrors.checkIn || nextErrors.checkOut) return;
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
    setRawSelection((prev) => (prev[roomId] ? { ...prev, [roomId]: update(prev[roomId]) } : prev));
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
    if (!stay || hasSelectionErrors(errors) || reserving) return;

    setReserving(true);
    try {
      // The cached session may not be loaded yet; confirm before redirecting.
      const user = cachedUser ?? (await getCurrentUser().catch(() => null));
      if (!user) {
        router.push(loginWithNext(currentPath()));
        return;
      }
      const booking = await createHotelBooking(
        toBookingPayload(hotelId, stay.checkIn, stay.checkOut, selection),
      );
      toast(`Rooms held for 10 minutes at ${hotelName}.`);
      router.push(ROUTES.hotelBookingPay(booking.id));
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          router.push(loginWithNext(currentPath()));
          return;
        }
        const message = error.messages.join(" ");
        if (error.status === 403) {
          setBanner(
            /verify/i.test(message)
              ? { kind: "verify", message }
              : { kind: "error", message: "Only traveller accounts can book rooms." },
          );
          return;
        }
        if (error.status === 409 || error.status === 404) {
          // The refreshed list drops rooms that are gone; the banner explains why,
          // so don't also show "select a room" until the next attempt.
          setSubmitted(false);
          setBanner({
            kind: "conflict",
            message: `${message || "One of your rooms is no longer available."} We've refreshed the list of free rooms.`,
          });
          router.refresh();
          return;
        }
        setBanner({
          kind: "error",
          message:
            error.status >= 500 || !message
              ? "We couldn't hold these rooms because of a problem on our side. Please try again."
              : message,
        });
        return;
      }
      setBanner({ kind: "error", message: "We couldn't reach the server. Please try again." });
    } finally {
      setReserving(false);
    }
  };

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
              if (checkOut && value && checkOut <= value) setCheckOut("");
            }}
            error={dateErrors.checkIn}
          />
          <DatePicker
            label="Check-out"
            placeholder="Add date"
            min={checkIn || today}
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
            {stay ? "Update dates" : "Check availability"}
          </Button>
        </form>

        {!stay ? (
          <EmptyState
            className="hotel-results-empty"
            title="Choose your dates"
            description="Pick check-in and check-out dates to see which rooms are free and what your stay costs."
          />
        ) : availabilityError ? (
          <div className="hotel-error-panel" role="alert">
            <p className="hotel-error-title">We couldn&apos;t load rooms</p>
            <p className="hotel-error-copy">{availabilityError}</p>
            <Button type="button" variant="secondary" size="sm" onClick={() => router.refresh()}>
              Try again
            </Button>
          </div>
        ) : rooms.length === 0 ? (
          <EmptyState
            className="hotel-results-empty"
            title="No rooms free for these dates"
            description="Try other dates, or search for another hotel nearby."
            action={
              <Link href={ROUTES.hotels} className="hotel-text-link">
                Back to search
              </Link>
            }
          />
        ) : (
          <>
            <p className="hotel-rooms-meta">
              {formatShortDateUtc(stay.checkIn)} – {formatShortDateUtc(stay.checkOut)} · {nights}{" "}
              {nights === 1 ? "night" : "nights"}
              {requested.guests
                ? ` · you searched for ${requested.guests} ${requested.guests === 1 ? "guest" : "guests"}`
                : ""}
              {requested.rooms && requested.rooms > 1 ? ` in ${requested.rooms} rooms` : ""}
            </p>
            <ul className="hotel-room-list" aria-label="Free rooms">
              {rooms.map((room) => {
                const guests = selection[room.id];
                const roomError = showErrors ? errors.rooms[room.id] : undefined;
                return (
                  <li key={room.id} className={guests ? "hotel-room is-selected" : "hotel-room"}>
                    <ChoiceCard
                      type="checkbox"
                      containerClassName="hotel-room-choice"
                      checked={Boolean(guests)}
                      onChange={(event) => toggleRoom(room.id, event.target.checked)}
                      title={roomTitle(room)}
                      description={
                        <>
                          <span className="hotel-room-facts">
                            {room.bedCount} {room.bedCount === 1 ? "bed" : "beds"} · sleeps {room.maxOccupancy}
                          </span>
                          <span className="hotel-room-price">
                            <span className="hotel-price-amount">{formatCents(room.pricePerNight)}</span>
                            <span className="hotel-price-unit"> / night · </span>
                            {formatCents(room.totalStayPrice)} for {nights}{" "}
                            {nights === 1 ? "night" : "nights"}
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
        )}
      </div>

      {stay && rooms.length > 0 && (
        <aside className="hotel-summary" aria-label="Reservation summary">
          <h2 className="hotel-section-label">Your reservation</h2>
          {selectedRooms.length === 0 ? (
            <p className="hotel-summary-empty">Select one or more rooms to see your total.</p>
          ) : (
            <ul className="hotel-summary-rooms">
              {selectedRooms.map((room) => {
                const guests = selection[room.id];
                return (
                  <li key={room.id}>
                    <span>
                      Room {room.number}
                      <span className="hotel-summary-guests">
                        {" "}
                        · {guests.adults} {guests.adults === 1 ? "adult" : "adults"}
                        {guests.childAges.length > 0 &&
                          `, ${guests.childAges.length} ${guests.childAges.length === 1 ? "child" : "children"}`}
                      </span>
                    </span>
                    <span className="hotel-summary-amount">{formatCents(room.totalStayPrice)}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <dl className="hotel-summary-facts">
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
              <dd>
                {selectedRooms.length === 0
                  ? "—"
                  : `${totals.adults} ${totals.adults === 1 ? "adult" : "adults"}${
                      totals.children > 0 ? `, ${totals.children} ${totals.children === 1 ? "child" : "children"}` : ""
                    }`}
              </dd>
            </div>
          </dl>
          <p className="hotel-summary-total" aria-live="polite">
            <span>Total</span>
            <span className="hotel-summary-total-amount">{formatCents(total)}</span>
          </p>

          {showErrors && errors.form && <FieldError message={errors.form} />}
          {showErrors && !errors.form && hasSelectionErrors(errors) && (
            <FieldError message="Fix the highlighted rooms to continue." />
          )}
          {banner && <BookingBanner banner={banner} />}

          <Button
            type="button"
            variant="primary"
            className="hotel-reserve-button"
            onClick={handleReserve}
            status={reserving ? "pending" : "idle"}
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

function BookingBanner({ banner }: { banner: Banner }) {
  return (
    <div className={`hotel-banner hotel-banner-${banner.kind}`} role="alert">
      <p className="hotel-banner-copy">{banner.message}</p>
      {banner.kind === "verify" && (
        <LinkButton href={ROUTES.verifyEmail}>Verify your email</LinkButton>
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

/** Adults and children (with individual ages 0–17) for one room (HTL-16). */
function RoomGuestsEditor({ roomId, maxOccupancy, guests, error, onChange }: RoomGuestsEditorProps) {
  const [adultsText, setAdultsText] = useState(String(guests.adults));
  const errorId = `room-${roomId}-error`;
  const atCapacity = guestsInRoom(guests) >= maxOccupancy;
  const childrenRef = useRef<HTMLDivElement>(null);
  const childCount = guests.childAges.length;
  const prevChildCount = useRef(childCount);

  // GEN-16: adding can disable "Add a child" and removing deletes the focused
  // row, so move focus on: to the new child's age, or back to "Add a child".
  useEffect(() => {
    const previous = prevChildCount.current;
    prevChildCount.current = childCount;
    if (childCount === previous) return;
    const target =
      childCount > previous ? ".hotel-child-row:last-child select" : "button[data-add-child]";
    childrenRef.current?.querySelector<HTMLElement>(target)?.focus();
  }, [childCount]);

  return (
    <fieldset
      className="hotel-room-guests"
      aria-describedby={error ? errorId : undefined}
      aria-invalid={error ? true : undefined}
    >
      <legend className="sr-only">Guests in this room</legend>
      <Input
        label="Adults"
        type="number"
        inputMode="numeric"
        min={0}
        max={MAX_ADULTS_PER_ROOM}
        value={adultsText}
        onChange={(event) => {
          const text = event.target.value;
          setAdultsText(text);
          const parsed = /^\d+$/.test(text.trim()) ? Number(text) : Number.NaN;
          onChange((prev) => ({ ...prev, adults: parsed }));
        }}
        disableNativeValidation
        fieldClassName="hotel-room-adults"
      />

      <div ref={childrenRef} className="hotel-room-children">
        <span className="field-label">Children</span>
        {guests.childAges.length === 0 && <p className="hotel-filters-note">No children in this room.</p>}
        <ul className="hotel-child-list">
          {guests.childAges.map((age, index) => (
            <li key={index} className="hotel-child-row">
              <Select
                label={`Child ${index + 1} age`}
                options={CHILD_AGE_OPTIONS}
                placeholder="Choose age"
                value={age < 0 ? "" : String(age)}
                invalid={Boolean(error) && age < 0}
                onChange={(event) => {
                  const nextAge = Number(event.target.value);
                  onChange((prev) => ({
                    ...prev,
                    childAges: prev.childAges.map((value, i) => (i === index ? nextAge : value)),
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
          ))}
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
