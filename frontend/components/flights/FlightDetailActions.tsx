"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { ApiError, getCurrentUser, type CabinType } from "@/lib/api";
import { loginWithNext, ROUTES } from "@/lib/routes";
import {
  serializeFlightSearchValues,
  type FlightSearchValues,
} from "./flight-search-helpers";

export interface CabinActionOption {
  name: CabinType;
  availableSeats: number;
}

interface FlightDetailActionsProps {
  flightId: string;
  cabins: CabinActionOption[];
  search: FlightSearchValues;
  requiredSeats?: number;
}

export function FlightDetailActions({
  flightId,
  cabins,
  search,
  requiredSeats,
}: FlightDetailActionsProps) {
  const router = useRouter();
  const [pendingCabin, setPendingCabin] = useState<CabinType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seatsNeeded = requiredSeats ?? Math.max(1, search.adults + search.children);

  const handleBook = async (cabin: CabinActionOption) => {
    if (pendingCabin) {
      return;
    }
    if (cabin.availableSeats <= 0 || cabin.availableSeats < seatsNeeded) {
      return;
    }
    setPendingCabin(cabin.name);
    setError(null);
    const target = new URLSearchParams({
      ...Object.fromEntries(serializeFlightSearchValues(search)),
      outboundFlightId: search.selectedOutboundId || flightId,
      outboundCabin: search.selectedOutboundCabin || cabin.name,
      adults: String(search.adults),
      children: String(search.children),
      infants: String(search.infants),
    });

    if (search.returnDate && !search.selectedOutboundId) {
      const returnSearch = serializeFlightSearchValues(search);
      returnSearch.set("selectedOutboundId", flightId);
      returnSearch.set("selectedOutboundCabin", cabin.name);
      returnSearch.set("selectedOutboundPage", String(search.page));
      returnSearch.set("page", "1");
      router.push(`${ROUTES.flights}?${returnSearch.toString()}`);
      return;
    }

    if (search.selectedOutboundId) {
      target.set("returnFlightId", flightId);
      target.set("returnCabin", cabin.name);
    }

    const nextPath = `${ROUTES.flightBook}?${target.toString()}`;
    try {
      const user = await getCurrentUser();
      if (!user) {
        router.push(loginWithNext(nextPath));
      } else if (user.role !== "user") {
        router.push(ROUTES.dashboard);
      } else {
        router.push(nextPath);
      }
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(caught.messages[0] ?? "We could not confirm your account.");
      } else {
        setError("We could not confirm your account. Try again.");
      }
      setPendingCabin(null);
    }
  };

  return (
    <div className="flight-detail-actions">
      {cabins.map((cabin) => {
        if (cabin.availableSeats <= 0) {
          return (
            <Button key={cabin.name} variant="secondary" disabled>
              Sold out
            </Button>
          );
        }
        if (cabin.availableSeats < seatsNeeded) {
          let seatWord = "seats";
          if (cabin.availableSeats === 1) {
            seatWord = "seat";
          }
          return (
            <Button key={cabin.name} variant="secondary" disabled>
              Only {cabin.availableSeats} {seatWord} left for your party
            </Button>
          );
        }
        let status: "pending" | "idle" = "idle";
        if (pendingCabin === cabin.name) {
          status = "pending";
        }
        let buttonLabel = `Select ${cabin.name} & book`;
        if (search.returnDate && !search.selectedOutboundId) {
          buttonLabel = `Choose ${cabin.name} outbound`;
        }
        return (
          <Button
            key={cabin.name}
            variant="primary"
            onClick={() => void handleBook(cabin)}
            disabled={pendingCabin !== null}
            status={status}
            pendingLabel="Continuing…"
          >
            {buttonLabel}
          </Button>
        );
      })}
      {error && <p className="flight-field-error" role="alert">{error}</p>}
    </div>
  );
}
