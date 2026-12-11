"use client";

import "@/styles/flight-bookings.css";
import Link from "next/link";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ApiError,
  createFlightBooking,
  getFlightDetails,
  MAX_EXTRA_BAGS_PER_PASSENGER,
  MAX_PASSENGERS_PER_BOOKING,
  resendVerification,
  type FlightDetailsResponse,
  type UserProfile,
} from "@/lib/api";
import {
  Button,
  ButtonLink,
  FormField,
  Heading,
  Input,
  SegmentedControl,
  SkeletonBlock,
} from "@/components/ui";
import {
  SeatLegend,
  SeatMap,
  type SeatAssignment,
} from "@/components/flight-bookings/SeatMap";
import { formatCents, formatDuration, formatShortDateUtc, parseLocalTime, plural } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import type { BookingLegSelection, PassengerCounts } from "./FlightBookingScreen";

type SeatDraftBySegment = Record<number, Record<number, string>>;

interface LegTabOption {
  value: string;
  label: string;
}

const EMPTY_SEAT_SET = new Set<string>();

type ExpectedPassengerType = "adult" | "child" | "infant";

interface PassengerFormData {
  fullName: string;
  dateOfBirth: string;
  passportNumber: string;
  extraBagWeights: number[];
  expectedType?: ExpectedPassengerType;
}

interface FlightBookingFormProps {
  legs: BookingLegSelection[];
  passengerCounts: PassengerCounts;
  selectionError?: string;
  searchHref: string;
  user: UserProfile;
}

function emptyPassenger(expectedType?: ExpectedPassengerType): PassengerFormData {
  return {
    fullName: "",
    dateOfBirth: "",
    passportNumber: "",
    extraBagWeights: [],
    expectedType,
  };
}

function makeInitialPassengers(counts: PassengerCounts): PassengerFormData[] {
  const roles: ExpectedPassengerType[] = [];
  for (let index = 0; index < counts.adults; index += 1) {
    roles.push("adult");
  }
  for (let index = 0; index < counts.children; index += 1) {
    roles.push("child");
  }
  for (let index = 0; index < counts.infants; index += 1) {
    roles.push("infant");
  }
  if (roles.length === 0) {
    roles.push("adult");
  }
  return roles
    .slice(0, MAX_PASSENGERS_PER_BOOKING)
    .map((role) => emptyPassenger(role));
}

function formatSearchedMix(counts: PassengerCounts): string | null {
  const parts: string[] = [];
  if (counts.adults > 0) {
    parts.push(plural(counts.adults, "adult", "adults"));
  }
  if (counts.children > 0) {
    parts.push(plural(counts.children, "child", "children"));
  }
  if (counts.infants > 0) {
    parts.push(plural(counts.infants, "infant", "infants"));
  }
  if (parts.length === 0) {
    return null;
  }
  return parts.join(", ");
}

function expectedTypeHint(expectedType?: ExpectedPassengerType): string {
  if (expectedType === "adult") {
    return "Expected: Adult (12+) — enter date of birth";
  }
  if (expectedType === "child") {
    return "Expected: Child (2–11) — enter date of birth";
  }
  if (expectedType === "infant") {
    return "Expected: Infant (under 2) — enter date of birth";
  }
  return "Enter date of birth";
}

function passengerType(dateOfBirth: string, departureDate: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) || !departureDate) {
    return null;
  }
  const [year, month, day] = dateOfBirth.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    dateOfBirth > departureDate
  ) {
    return null;
  }
  let birthdayPending = 0;
  if (departureDate.slice(5) < dateOfBirth.slice(5)) {
    birthdayPending = 1;
  }
  const age = Number(departureDate.slice(0, 4)) - year - birthdayPending;
  if (age >= 12) {
    return "Adult 12+";
  }
  if (age >= 2) {
    return "Child 2–11";
  }
  return "Infant under 2 · 10% fare, no seat";
}

function legDescription(flight: FlightDetailsResponse) {
  return `${flight.departure.iataCode} to ${flight.arrival.iataCode}`;
}

export function FlightBookingForm({
  legs,
  passengerCounts,
  selectionError,
  searchHref,
  user,
}: FlightBookingFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [flights, setFlights] = useState<FlightDetailsResponse[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(selectionError ?? null);
  const [passengers, setPassengers] = useState(() => makeInitialPassengers(passengerCounts));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [creating, setCreating] = useState(false);
  const [resending, setResending] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState<string | null>(null);
  const [activeSegmentIndex, setActiveSegmentIndex] = useState(0);
  const [activePassengerIndex, setActivePassengerIndex] = useState(0);
  const [selectedSeats, setSelectedSeats] = useState<SeatDraftBySegment>({});

  useEffect(() => {
    if (selectionError || legs.length === 0) {
      return;
    }
    const controller = new AbortController();
    Promise.all(
      legs.map((leg) => getFlightDetails(leg.flightId, { signal: controller.signal })),
    )
      .then(setFlights)
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        if (error instanceof ApiError) {
          setLoadError(error.messages[0] ?? "Flight details could not be loaded.");
        } else {
          setLoadError("Flight details could not be loaded. Try again.");
        }
      });
    return () => controller.abort();
  }, [legs, selectionError]);

  const departureDate = flights?.[0]?.departure.localTime.slice(0, 10) ?? "";
  const cabinOptions = flights?.map((flight, index) =>
    flight.cabins.find((cabin) => cabin.name === legs[index]?.cabinName),
  ) ?? [];
  let maxExtraBags = 0;
  if (flights?.length) {
    maxExtraBags = Math.min(
      MAX_EXTRA_BAGS_PER_PASSENGER,
      ...flights.map((flight) => flight.baggagePolicy.maxExtraBagCount),
    );
  }
  let maxBagWeight = 0;
  if (flights?.length && cabinOptions.every(Boolean)) {
    maxBagWeight = Math.min(
      ...flights.map((flight, index) => {
        const freeBagWeight = cabinOptions[index]?.freeBagWeight ?? 0;
        if (freeBagWeight > 0) {
          return freeBagWeight;
        }
        return flight.maxBagWeight;
      }),
    );
  }

  const passengerTypes = passengers.map((passenger) =>
    passengerType(passenger.dateOfBirth, departureDate),
  );
  const passengerSummary = useMemo<PassengerCounts>(() => {
    const adults = passengerTypes.filter((type) => type === "Adult 12+").length;
    const children = passengerTypes.filter((type) => type === "Child 2–11").length;
    const infants = passengerTypes.filter((type) =>
      type?.startsWith("Infant"),
    ).length;
    return { adults, children, infants };
  }, [passengerTypes]);

  const effectiveSummary = useMemo<PassengerCounts>(() => {
    let adults = 0;
    let children = 0;
    let infants = 0;
    passengers.forEach((passenger, index) => {
      const resolved = passengerTypes[index];
      if (resolved === "Adult 12+") {
        adults += 1;
      } else if (resolved === "Child 2–11") {
        children += 1;
      } else if (resolved?.startsWith("Infant")) {
        infants += 1;
      } else if (passenger.expectedType === "child") {
        children += 1;
      } else if (passenger.expectedType === "infant") {
        infants += 1;
      } else {
        adults += 1;
      }
    });
    return { adults, children, infants };
  }, [passengers, passengerTypes]);

  const farePending = passengerTypes.some((type) => type === null);
  const searchedMix = formatSearchedMix(passengerCounts);
  const seatedPassengerIndexes = useMemo(() => {
    const indexes: number[] = [];
    passengers.forEach((passenger, index) => {
      const type = passengerTypes[index];
      if (type) {
        if (!type.startsWith("Infant")) {
          indexes.push(index);
        }
      } else if (passenger.expectedType !== "infant") {
        indexes.push(index);
      }
    });
    return indexes;
  }, [passengers, passengerTypes]);

  let effectiveActivePassenger = activePassengerIndex;
  if (!seatedPassengerIndexes.includes(effectiveActivePassenger)) {
    effectiveActivePassenger = seatedPassengerIndexes[0] ?? 0;
  }

  const activeSegmentSeats = useMemo(() => {
    return selectedSeats[activeSegmentIndex] ?? {};
  }, [selectedSeats, activeSegmentIndex]);

  const activeAssignedMap = useMemo(() => {
    const map = new Map<string, SeatAssignment>();
    for (const pIndex of seatedPassengerIndexes) {
      const code = activeSegmentSeats[pIndex];
      if (code) {
        const name = passengers[pIndex]?.fullName.trim() || `Passenger ${pIndex + 1}`;
        map.set(code, {
          label: name,
          short: String(pIndex + 1),
          active: pIndex === effectiveActivePassenger,
        });
      }
    }
    return map;
  }, [activeSegmentSeats, effectiveActivePassenger, passengers, seatedPassengerIndexes]);

  const handleSelectSeat = (seatCode: string) => {
    setFormError(null);
    const segSeats = { ...(selectedSeats[activeSegmentIndex] ?? {}) };
    let nextUnassigned: number | undefined;
    if (segSeats[effectiveActivePassenger] === seatCode) {
      delete segSeats[effectiveActivePassenger];
    } else {
      const currentSeat = segSeats[effectiveActivePassenger];
      const holderEntry = Object.entries(segSeats).find(
        ([, assignedCode]) => assignedCode === seatCode,
      );
      if (holderEntry && Number(holderEntry[0]) !== effectiveActivePassenger) {
        const holderIndex = Number(holderEntry[0]);
        if (currentSeat) {
          segSeats[holderIndex] = currentSeat;
        } else {
          delete segSeats[holderIndex];
        }
      }
      segSeats[effectiveActivePassenger] = seatCode;
      nextUnassigned = seatedPassengerIndexes.find(
        (pIndex) => pIndex !== effectiveActivePassenger && !segSeats[pIndex],
      );
    }
    setSelectedSeats((current) => ({ ...current, [activeSegmentIndex]: segSeats }));
    if (nextUnassigned !== undefined) {
      setActivePassengerIndex(nextUnassigned);
    }
  };

  const clearSegmentSeats = (segmentIndex: number) => {
    setFormError(null);
    setSelectedSeats((current) => {
      const next = { ...current };
      delete next[segmentIndex];
      return next;
    });
  };
  const fareTotal = flights?.reduce((total, flight, index) => {
    const seatPrice = cabinOptions[index]?.seatPrice ?? 0;
    return (
      total +
      seatPrice * (effectiveSummary.adults + effectiveSummary.children) +
      Math.round(seatPrice * 0.1) * effectiveSummary.infants
    );
  }, 0) ?? 0;
  const baggageFee = flights?.reduce((total, flight) => {
    const bagCount = passengers.reduce(
      (count, passenger) => count + passenger.extraBagWeights.length,
      0,
    );
    return total + flight.baggagePolicy.priceExtraBag * bagCount;
  }, 0) ?? 0;

  const updatePassenger = (
    index: number,
    field: keyof PassengerFormData,
    value: string | number[],
  ) => {
    setPassengers((current) =>
      current.map((passenger, passengerIndex) => {
        if (passengerIndex === index) {
          return { ...passenger, [field]: value };
        }
        return passenger;
      }),
    );
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[`${index}.${field}`];
      if (field === "extraBagWeights") {
        const bagErrorPrefix = `${index}.extraBagWeights.`;
        for (const key of Object.keys(next)) {
          if (key.startsWith(bagErrorPrefix)) {
            delete next[key];
          }
        }
      }
      delete next.form;
      return next;
    });
  };

  const updateBagWeight = (passengerIndex: number, bagIndex: number, value: string) => {
    let weight = 0;
    if (value !== "") {
      weight = Number(value);
    }
    const passenger = passengers[passengerIndex];
    if (!passenger) {
      return;
    }
    const nextWeights = [...passenger.extraBagWeights];
    nextWeights[bagIndex] = weight;
    setPassengers((current) =>
      current.map((item, itemIndex) => {
        if (itemIndex === passengerIndex) {
          return { ...item, extraBagWeights: nextWeights };
        }
        return item;
      }),
    );
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[`${passengerIndex}.extraBagWeights`];
      delete next[`${passengerIndex}.extraBagWeights.${bagIndex}`];
      delete next.form;
      return next;
    });
  };

  const validate = (): boolean => {
    const nextErrors: Record<string, string> = {};
    if (!flights || flights.length !== legs.length) {
      setFormError("Flight details are not ready. Try again before continuing.");
      return false;
    }
    if (passengers.length === 0) {
      nextErrors.form = "Add at least one passenger.";
    }
    if (passengers.length > MAX_PASSENGERS_PER_BOOKING) {
      nextErrors.form = `A booking can include up to ${MAX_PASSENGERS_PER_BOOKING} passengers.`;
    }
    const types = passengers.map((passenger, index) => {
      const passengerName = passenger.fullName.trim();
      if (passengerName.length < 1 || passengerName.length > 100) {
        nextErrors[`${index}.fullName`] = "Enter a name between 1 and 100 characters.";
      }
      if (!passenger.dateOfBirth) {
        nextErrors[`${index}.dateOfBirth`] = "Enter the passenger's date of birth.";
      } else if (!passengerType(passenger.dateOfBirth, departureDate)) {
        nextErrors[`${index}.dateOfBirth`] =
          "Enter a valid date of birth on or before the outbound departure.";
      }
      if (!/^[A-Za-z0-9]{5,20}$/.test(passenger.passportNumber.trim())) {
        nextErrors[`${index}.passportNumber`] =
          "Enter 5–20 letters or numbers, without spaces.";
      }
      if (passenger.extraBagWeights.length > maxExtraBags) {
        nextErrors[`${index}.extraBagWeights`] =
          `This flight allows up to ${maxExtraBags} extra bags per passenger.`;
      }
      passenger.extraBagWeights.forEach((weight, bagIndex) => {
        if (!Number.isInteger(weight) || weight < 1 || weight > maxBagWeight) {
          nextErrors[`${index}.extraBagWeights.${bagIndex}`] =
            `Each extra bag must weigh between 1 and ${maxBagWeight} kg.`;
        }
      });
      return passengerType(passenger.dateOfBirth, departureDate);
    });

    const normalizedPassports = passengers.map((passenger) =>
      passenger.passportNumber.replace(/\s+/g, "").toUpperCase(),
    );
    if (new Set(normalizedPassports).size !== normalizedPassports.length) {
      normalizedPassports.forEach((passport, index) => {
        if (normalizedPassports.indexOf(passport) !== index) {
          nextErrors[`${index}.passportNumber`] = "Each passenger needs a unique passport or ID number.";
        }
      });
    }
    const adults = types.filter((type) => type === "Adult 12+").length;
    const infants = types.filter((type) => type?.startsWith("Infant")).length;
    if (adults === 0) {
      nextErrors.form = "At least one adult (12 or older) is required.";
    }
    if (infants > adults) {
      nextErrors.form = "Each infant must travel with an adult.";
    }

    for (let index = 0; index < flights.length; index += 1) {
      const cabin = cabinOptions[index];
      if (!cabin) {
        nextErrors.form = "The selected cabin is no longer available.";
      } else if (cabin.availableSeats < adults + types.filter((type) => type === "Child 2–11").length) {
        nextErrors.form = "There are not enough seats for this party. Choose another flight or reduce the number of seated passengers.";
      } else {
        const segSeats = selectedSeats[index] ?? {};
        const assignedCount = seatedPassengerIndexes.filter((pIndex) => Boolean(segSeats[pIndex])).length;
        if (assignedCount > 0 && assignedCount < seatedPassengerIndexes.length) {
          let legLabel = "Return";
          if (index === 0) {
            legLabel = "Outbound";
          }
          nextErrors.form = `Select a seat for every seated passenger on ${legLabel}, or clear seats to assign automatically.`;
        }
      }
    }

    setFieldErrors(nextErrors);
    setFormError(nextErrors.form ?? null);
    if (Object.keys(nextErrors).length > 0) {
      const firstField = Object.keys(nextErrors).find((key) => key !== "form");
      const [passengerIndex, field, bagIndex] = firstField?.split(".") ?? [];
      let targetId: string | null = null;
      if (passengerIndex && field) {
        if (field === "extraBagWeights") {
          targetId = `passenger-${passengerIndex}-bag-${bagIndex ?? "0"}`;
        } else {
          targetId = `passenger-${passengerIndex}-${field}`;
        }
      } else if (passengers[0]) {
        targetId = "passenger-0-dateOfBirth";
      }
      if (targetId) {
        window.requestAnimationFrame(() => {
          formRef.current?.querySelector<HTMLElement>(`#${targetId}`)?.focus();
        });
      }
    }
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setConflict(false);
    if (creating || !validate()) {
      return;
    }
    if (!user.isVerified) {
      setFormError("Verify your email address before creating a flight booking.");
      return;
    }

    setCreating(true);
    setFormError(null);
    try {
      const booking = await createFlightBooking({
        segments: legs.map((leg, index) => {
          const segSeats = selectedSeats[index] ?? {};
          const chosen = seatedPassengerIndexes.map((pIndex) => segSeats[pIndex]).filter(Boolean);
          if (chosen.length === seatedPassengerIndexes.length && chosen.length > 0) {
            return {
              flightId: leg.flightId,
              cabinName: leg.cabinName,
              seats: chosen,
            };
          }
          return {
            flightId: leg.flightId,
            cabinName: leg.cabinName,
          };
        }),
        passengers: passengers.map((passenger) => ({
          fullName: passenger.fullName.trim(),
          dateOfBirth: passenger.dateOfBirth,
          passportNumber: passenger.passportNumber.trim(),
          extraBagWeights: passenger.extraBagWeights,
        })),
      });
      router.push(ROUTES.flightCheckout(booking.id));
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setConflict(true);
        setFormError(
          error.messages[0] ??
            "Seats changed while you were entering details. Choose different seats or search again.",
        );
        Promise.all(legs.map((leg) => getFlightDetails(leg.flightId)))
          .then((refreshed) => {
            setFlights(refreshed);
          })
          .catch(() => {
            // Keep existing flight details if refresh fails.
          });
      } else if (error instanceof ApiError && error.status === 403 && !user.isVerified) {
        setFormError("Verify your email address before creating a flight booking.");
      } else if (error instanceof ApiError) {
        setFormError(error.messages[0] ?? "Your booking could not be created.");
      } else {
        setFormError("Your booking could not be created. Try again.");
      }
      setCreating(false);
    }
  };

  const handleResendVerification = async () => {
    if (resending) {
      return;
    }
    setResending(true);
    setVerificationMessage(null);
    try {
      const response = await resendVerification(user.emailAddress);
      setVerificationMessage(response.message);
    } catch (error) {
      if (error instanceof ApiError) {
        setVerificationMessage(error.messages[0] ?? "We could not resend the verification email.");
      } else {
        setVerificationMessage("We could not resend the verification email. Try again.");
      }
    } finally {
      setResending(false);
    }
  };

  if (loadError || selectionError) {
    return (
      <div className="app-container flights-page">
        <Breadcrumbs items={[{ label: "Flights", href: searchHref }, { label: "Passenger details" }]} />
        <div className="flight-error-panel" role="alert">
          <Heading as="h1">Your flight selection needs attention</Heading>
          <p>{loadError ?? selectionError}</p>
          <ButtonLink href={searchHref} variant="secondary">Search flights again</ButtonLink>
        </div>
      </div>
    );
  }

  if (!flights) {
    return (
      <div className="app-container flights-page" aria-busy="true">
        <Breadcrumbs items={[{ label: "Flights", href: searchHref }, { label: "Passenger details" }]} />
        <Heading as="h1">Loading your selected flights</Heading>
        <SkeletonBlock className="flight-panel-skeleton" />
      </div>
    );
  }

  let resendLabel = "Resend verification email";
  if (resending) {
    resendLabel = "Sending";
  }
  let partyCountsLabel = [
    passengerSummary.adults,
    passengerSummary.children,
    passengerSummary.infants,
  ].join(" · ");
  const fareTotalLabel = formatCents(fareTotal);
  const estimatedTotalLabel = formatCents(fareTotal + baggageFee);
  let estimatedTotalHeading = "Estimated total";
  if (farePending) {
    partyCountsLabel = `${[
      effectiveSummary.adults,
      effectiveSummary.children,
      effectiveSummary.infants,
    ].join(" · ")} (est.)`;
    estimatedTotalHeading = "Estimated total (confirmed once dates of birth are entered)";
  }
  let submitLabel = "Continue to payment";
  if (creating) {
    submitLabel = "Creating your 10-minute hold";
  }

  return (
    <div className="app-container flights-page flight-booking-page">
      <Breadcrumbs items={[{ label: "Flights", href: searchHref }, { label: "Passenger details" }]} />
      <header className="flights-page-header">
        <p className="eyebrow">Booking · Passenger details</p>
        <Heading as="h1">Who is traveling?</Heading>
        <p className="flights-page-intro">
          Passenger type is based on age on the outbound departure date. Prices are in USD.
        </p>
        {searchedMix && (
          <p className="meta-text">Searched for: {searchedMix}</p>
        )}
      </header>

      {!user.isVerified && (
        <section className="flight-verification-notice" aria-labelledby="verification-heading">
          <div>
            <Heading as="h2" id="verification-heading" scale="h3">Verify your email before booking</Heading>
            <p>We sent a verification link to {user.emailAddress}. Booking creation is unavailable until your account is verified.</p>
            {verificationMessage && <p role="status">{verificationMessage}</p>}
          </div>
          <Button variant="secondary" onClick={() => void handleResendVerification()} disabled={resending}>
            {resendLabel}
          </Button>
        </section>
      )}

      {formError && (
        <div className="flight-error-panel" role="alert">
          <p>{formError}</p>
          {conflict && (
            <ButtonLink href={searchHref} variant="secondary">Search for available flights</ButtonLink>
          )}
        </div>
      )}

      <form
        ref={formRef}
        className="flight-booking-layout"
        onSubmit={(event) => void handleSubmit(event)}
        noValidate
      >
        <div className="flight-passenger-list">
          {passengers.map((passenger, index) => {
            const type = passengerTypes[index];
            const fieldKey = (field: keyof PassengerFormData) =>
              fieldErrors[`${index}.${field}`];
            let nameAutoComplete = "off";
            if (index === 0) {
              nameAutoComplete = "name";
            }
            return (
              <section className="flight-passenger-card" key={`passenger-${index}`}>
                <header className="flight-passenger-heading">
                  <div>
                    <p className="eyebrow">Passenger {index + 1}</p>
                    <Heading as="h2" scale="h3">{type ?? expectedTypeHint(passenger.expectedType)}</Heading>
                  </div>
                  {passengers.length > 1 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      type="button"
                      onClick={() => {
                        setPassengers((current) => current.filter((_, itemIndex) => itemIndex !== index));
                        setSelectedSeats((current) => {
                          const next: SeatDraftBySegment = {};
                          for (const [segKey, segSeats] of Object.entries(current)) {
                            const reindexed: Record<number, string> = {};
                            for (const [pKey, seatCode] of Object.entries(segSeats)) {
                              const pIndex = Number(pKey);
                              if (pIndex < index) {
                                reindexed[pIndex] = seatCode;
                              } else if (pIndex > index) {
                                reindexed[pIndex - 1] = seatCode;
                              }
                            }
                            if (Object.keys(reindexed).length > 0) {
                              next[Number(segKey)] = reindexed;
                            }
                          }
                          return next;
                        });
                        setActivePassengerIndex((current) => {
                          if (current === index) {
                            return 0;
                          }
                          if (current > index) {
                            return current - 1;
                          }
                          return current;
                        });
                        setFieldErrors({});
                      }}
                    >
                      Remove passenger
                    </Button>
                  )}
                </header>
                <div className="flight-passenger-fields">
                  <Input
                    id={`passenger-${index}-fullName`}
                    name={`passenger-${index}-fullName`}
                    label="Full name"
                    maxLength={100}
                    required
                    autoComplete={nameAutoComplete}
                    value={passenger.fullName}
                    error={fieldKey("fullName")}
                    onChange={(event) => updatePassenger(index, "fullName", event.target.value)}
                  />
                  <Input
                    id={`passenger-${index}-dateOfBirth`}
                    label="Date of birth"
                    type="date"
                    required
                    value={passenger.dateOfBirth}
                    onChange={(event) => updatePassenger(index, "dateOfBirth", event.target.value)}
                    max={departureDate}
                    error={fieldKey("dateOfBirth")}
                  />
                  <Input
                    id={`passenger-${index}-passportNumber`}
                    name={`passenger-${index}-passportNumber`}
                    label="Passport or ID number"
                    minLength={5}
                    maxLength={20}
                    pattern="[A-Za-z0-9]{5,20}"
                    required
                    autoComplete="off"
                    value={passenger.passportNumber}
                    error={fieldKey("passportNumber")}
                    onChange={(event) => updatePassenger(index, "passportNumber", event.target.value)}
                    onBlur={(event) =>
                      updatePassenger(index, "passportNumber", event.currentTarget.value.trim().toUpperCase())
                    }
                  />
                </div>
                <div className="flight-extra-baggage">
                  <div>
                    <h3>Extra baggage</h3>
                    <p className="meta-text">
                      Up to {maxExtraBags} bags per passenger · {maxBagWeight} kg maximum per bag
                    </p>
                  </div>
                  <div className="flight-bag-controls">
                    {passenger.extraBagWeights.map((weight, bagIndex) => (
                      <div className="flight-bag-row" key={`bag-${bagIndex}`}>
                        <FormField
                          label={`Bag ${bagIndex + 1} weight (kg)`}
                          htmlFor={`passenger-${index}-bag-${bagIndex}`}
                          error={fieldErrors[`${index}.extraBagWeights.${bagIndex}`]}
                        >
                          <input
                            id={`passenger-${index}-bag-${bagIndex}`}
                            className="input tabular-val"
                            type="number"
                            min="1"
                            max={maxBagWeight}
                            step="1"
                            inputMode="numeric"
                            value={weight || ""}
                            onChange={(event) => updateBagWeight(index, bagIndex, event.target.value)}
                          />
                        </FormField>
                        <Button
                          variant="ghost"
                          size="sm"
                          type="button"
                          onClick={() =>
                            updatePassenger(
                              index,
                              "extraBagWeights",
                              passenger.extraBagWeights.filter((_, itemIndex) => itemIndex !== bagIndex),
                            )
                          }
                        >
                          Remove bag
                        </Button>
                      </div>
                    ))}
                    <Button
                      variant="secondary"
                      size="sm"
                      type="button"
                      disabled={passenger.extraBagWeights.length >= maxExtraBags || maxExtraBags === 0}
                      onClick={() =>
                        updatePassenger(index, "extraBagWeights", [
                          ...passenger.extraBagWeights,
                          1,
                        ])
                      }
                    >
                      Add extra bag
                    </Button>
                  </div>
                  {fieldErrors[`${index}.extraBagWeights`] && (
                    <p className="flight-field-error" role="alert">
                      {fieldErrors[`${index}.extraBagWeights`]}
                    </p>
                  )}
                </div>
              </section>
            );
          })}
          <div className="flight-add-passenger">
            <Button
              variant="secondary"
              type="button"
              disabled={passengers.length >= MAX_PASSENGERS_PER_BOOKING}
              onClick={() => setPassengers((current) => [...current, emptyPassenger()])}
            >
              Add passenger
            </Button>
            <span className="meta-text">
              {passengers.length} of {MAX_PASSENGERS_PER_BOOKING} passengers
            </span>
          </div>

          {cabinOptions[activeSegmentIndex] && seatedPassengerIndexes.length > 0 && (
            <section className="flight-passenger-card" aria-labelledby="booking-seat-map-heading">
              <header className="flight-passenger-heading">
                <div>
                  <p className="eyebrow">Seat selection (optional)</p>
                  <Heading as="h2" id="booking-seat-map-heading" scale="h3">
                    Choose your seats
                  </Heading>
                  <p className="meta-text">
                    Pick a seat for each seated passenger, or leave blank to assign automatically.
                  </p>
                </div>
                {Object.keys(activeSegmentSeats).length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    onClick={() => clearSegmentSeats(activeSegmentIndex)}
                  >
                    Clear seats
                  </Button>
                )}
              </header>

              {flights.length > 1 && (
                <SegmentedControl
                  label="Flight leg"
                  value={String(activeSegmentIndex)}
                  onChange={(value) => setActiveSegmentIndex(Number(value))}
                  options={flights.map((flight, index): LegTabOption => {
                    let legTitle = "Return";
                    if (index === 0) {
                      legTitle = "Outbound";
                    }
                    return {
                      value: String(index),
                      label: `${legTitle} (${flight.departure.iataCode} → ${flight.arrival.iataCode})`,
                    };
                  })}
                />
              )}

              <div className="fb-seat-passengers" role="group" aria-label="Passengers needing a seat">
                {seatedPassengerIndexes.map((pIndex) => {
                  const p = passengers[pIndex];
                  const seat = activeSegmentSeats[pIndex];
                  const isActive = pIndex === effectiveActivePassenger;
                  let buttonVariant: "primary" | "secondary" = "secondary";
                  if (isActive) {
                    buttonVariant = "primary";
                  }
                  return (
                    <Button
                      key={pIndex}
                      type="button"
                      size="sm"
                      variant={buttonVariant}
                      onClick={() => setActivePassengerIndex(pIndex)}
                    >
                      {p?.fullName.trim() || `Passenger ${pIndex + 1}`}: {seat ?? "Auto"}
                    </Button>
                  );
                })}
              </div>

              <SeatLegend />
              <SeatMap
                seats={cabinOptions[activeSegmentIndex].seats}
                partySeats={EMPTY_SEAT_SET}
                assigned={activeAssignedMap}
                onSelect={handleSelectSeat}
                caption={`${legs[activeSegmentIndex]?.cabinName ?? "Cabin"} seat map for ${legDescription(flights[activeSegmentIndex])}`}
              />
            </section>
          )}
        </div>

        <aside className="flight-booking-summary receipt-paper" aria-labelledby="booking-summary-heading">
          <p className="eyebrow">Before payment</p>
          <Heading as="h2" id="booking-summary-heading" scale="h3">Booking summary</Heading>
          <div className="flight-summary-segments">
            {flights.map((flight, index) => {
              let legLabel = "Return";
              if (index === 0) {
                legLabel = "Outbound";
              }
              const departureLocal = parseLocalTime(flight.departure.localTime);
              const arrivalLocal = parseLocalTime(flight.arrival.localTime);
              return (
                <div className="flight-summary-segment" key={flight.id}>
                  <p>{legLabel} · {legs[index]?.cabinName}</p>
                  <strong>{legDescription(flight)}</strong>
                  <span>{flight.airline.name} {flight.number}</span>
                  <time dateTime={flight.departure.localTime}>
                    {formatShortDateUtc(departureLocal.date)} {departureLocal.time} · {flight.departure.timeZone}
                  </time>
                  <span aria-hidden="true">to</span>
                  <time dateTime={flight.arrival.localTime}>
                    {formatShortDateUtc(arrivalLocal.date)} {arrivalLocal.time} · {flight.arrival.timeZone}
                  </time>
                  <span className="meta-text">
                    {formatDuration(flight.departure.timestamp, flight.arrival.timestamp)}
                  </span>
                  <span className="meta-text">
                    Seats:{" "}
                    {(() => {
                      const segSeats = selectedSeats[index] ?? {};
                      const chosen = seatedPassengerIndexes.map((pIndex) => segSeats[pIndex]).filter(Boolean);
                      if (chosen.length === seatedPassengerIndexes.length && chosen.length > 0) {
                        return chosen.join(", ");
                      }
                      return "Assigned automatically";
                    })()}
                  </span>
                </div>
              );
            })}
          </div>
          <dl className="flight-summary-costs receipt-ledger">
            <div>
              <dt>Passengers</dt>
              <dd>{passengers.length}</dd>
            </div>
            <div>
              <dt>Adults · children · infants</dt>
              <dd>{partyCountsLabel}</dd>
            </div>
            <div>
              <dt>Flight fares</dt>
              <dd className="tabular-val">{fareTotalLabel}</dd>
            </div>
            <div>
              <dt>Extra baggage</dt>
              <dd className="tabular-val">{formatCents(baggageFee)}</dd>
            </div>
            <div className="flight-summary-total receipt-total">
              <dt>{estimatedTotalHeading}</dt>
              <dd className="tabular-val">{estimatedTotalLabel}</dd>
            </div>
          </dl>
          <p className="meta-text">
            The final price and seat hold are confirmed by the booking service when you continue.
          </p>
          <Button type="submit" fullWidth disabled={creating || !user.isVerified}>
            {submitLabel}
          </Button>
          <Link className="flight-cancel-link" href={searchHref}>Return to flight search</Link>
        </aside>
      </form>
    </div>
  );
}
