"use client";

import {
  Button,
  ButtonLink,
  EmptyState,
  SkeletonBlock,
  SkeletonLine,
} from "@/components/ui";
import { ROUTES } from "@/lib/routes";

/** Geometry-matched loading state for the booking pages (zero CLS). */
export function FlightBookingsSkeleton({ rows = 3 }: { rows?: number }) {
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

/**
 * ACC-11: a missing booking and someone else's booking look the same (404),
 * so the copy never confirms that the id exists.
 */
export function FlightBookingUnavailable({
  kind,
  onRetry,
}: {
  kind: "not-found" | "error";
  onRetry?: () => void;
}) {
  const notFound = kind === "not-found";
  return (
    <div className="app-container bookings-page fb-page">
      <EmptyState
        mark={notFound ? "—" : "!"}
        title={notFound ? "Booking not found" : "Booking unavailable"}
        description={
          notFound
            ? "This booking doesn't exist, or it belongs to another account."
            : "We couldn't load this flight booking. Check your connection and try again."
        }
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
