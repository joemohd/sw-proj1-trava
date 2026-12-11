"use client";

import { Suspense } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import { SkeletonLine } from "@/components/ui";
import type { CabinType, UserProfile } from "@/lib/api";
import { FlightBookingForm } from "./FlightBookingForm";

export interface BookingLegSelection {
  flightId: string;
  cabinName: CabinType;
}

export interface PassengerCounts {
  adults: number;
  children: number;
  infants: number;
}

interface FlightBookingScreenProps {
  legs: BookingLegSelection[];
  passengerCounts: PassengerCounts;
  loginNextPath: string;
  searchHref: string;
  selectionError?: string;
}

export function FlightBookingScreen(props: FlightBookingScreenProps) {
  return (
    <AuthenticatedShell
      allowedRoles={["user"]}
      mainLabel="Passenger details"
      loginNextPath={props.loginNextPath}
    >
      {(user: UserProfile) => (
        <Suspense fallback={<SkeletonLine variant="title" />}>
          <FlightBookingForm
            {...props}
            user={user}
            key={props.legs.map((leg) => `${leg.flightId}:${leg.cabinName}`).join("|")}
          />
        </Suspense>
      )}
    </AuthenticatedShell>
  );
}
