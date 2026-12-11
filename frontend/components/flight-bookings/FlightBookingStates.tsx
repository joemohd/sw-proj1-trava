"use client";

import {
  Button,
  ButtonLink,
  EmptyState,
  SkeletonBlock,
  SkeletonLine,
} from "@/components/ui";
import { ROUTES } from "@/lib/routes";

export interface FlightBookingsSkeletonProps {
  rows?: number;
}

export function FlightBookingsSkeleton({ rows = 3 }: FlightBookingsSkeletonProps) {
  return (
    <div
      className="app-container bookings-page fb-page"
      role="status"
      aria-busy="true"
      aria-label="Loading flight bookings"
    >
      <div className="grid gap-2">
        <SkeletonLine variant="short" />
        <SkeletonLine variant="title" />
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <SkeletonBlock key={i} className="fb-skeleton-card" />
      ))}
    </div>
  );
}

export interface FlightBookingUnavailableProps {
  kind: "not-found" | "error";
  onRetry?: () => void;
}

export function FlightBookingUnavailable({
  kind,
  onRetry,
}: FlightBookingUnavailableProps) {
  const notFound = kind === "not-found";
  let mark = "!";
  let title = "Booking unavailable";
  let description =
    "We couldn't load this flight booking. Check your connection and try again.";
  if (notFound) {
    mark = "—";
    title = "Booking not found";
    description = "This booking doesn't exist, or it belongs to another account.";
  }
  return (
    <div className="app-container bookings-page fb-page">
      <EmptyState
        mark={mark}
        title={title}
        description={description}
        action={
          <div className="flex flex-wrap justify-center gap-3">
            {!notFound && onRetry && (
              <Button type="button" variant="primary" size="sm" onClick={onRetry}>
                Try again
              </Button>
            )}
            <ButtonLink href={ROUTES.myFlightBookings} variant="secondary" size="sm">
              My flight bookings
            </ButtonLink>
          </div>
        }
      />
    </div>
  );
}
