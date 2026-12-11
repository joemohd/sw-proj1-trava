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

interface FlightDetailActionsProps {
  flightId: string;
  cabins: CabinType[];
  search: FlightSearchValues;
}

export function FlightDetailActions({
  flightId,
  cabins,
  search,
}: FlightDetailActionsProps) {
  const router = useRouter();
  const [pendingCabin, setPendingCabin] = useState<CabinType | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleBook = async (cabin: CabinType) => {
    if (pendingCabin) return;
    setPendingCabin(cabin);
    setError(null);
    const target = new URLSearchParams({
      outboundFlightId: search.selectedOutboundId || flightId,
      outboundCabin: search.selectedOutboundCabin || cabin,
      adults: String(search.adults),
      children: String(search.children),
      infants: String(search.infants),
    });

    if (search.returnDate && !search.selectedOutboundId) {
      const returnSearch = serializeFlightSearchValues(search);
      returnSearch.set("selectedOutboundId", flightId);
      returnSearch.set("selectedOutboundCabin", cabin);
      returnSearch.set("selectedOutboundPage", String(search.page));
      returnSearch.set("page", "1");
      router.push(`${ROUTES.flights}?${returnSearch.toString()}`);
      return;
    }

    if (search.selectedOutboundId) {
      target.set("returnFlightId", flightId);
      target.set("returnCabin", cabin);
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
      setError(
        caught instanceof ApiError
          ? (caught.messages[0] ?? "We could not confirm your account.")
          : "We could not confirm your account. Try again.",
      );
      setPendingCabin(null);
    }
  };

  return (
    <div className="flight-detail-actions">
      {cabins.map((cabin) => (
        <Button
          key={cabin}
          variant="primary"
          onClick={() => void handleBook(cabin)}
          disabled={pendingCabin !== null}
          status={pendingCabin === cabin ? "pending" : "idle"}
          pendingLabel="Continuing…"
        >
          {search.returnDate && !search.selectedOutboundId
            ? `Choose ${cabin} outbound`
            : `Select ${cabin} & book`}
        </Button>
      ))}
      {error && <p className="flight-field-error" role="alert">{error}</p>}
    </div>
  );
}
