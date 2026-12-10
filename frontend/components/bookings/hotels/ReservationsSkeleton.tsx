import { SkeletonBlock, SkeletonLine } from "@/components/ui";

/** Server-renderable placeholder while the reservations load. */
export function ReservationsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="app-container hotel-bookings-page" role="status" aria-label="Loading reservations">
      <SkeletonLine variant="short" />
      <SkeletonLine variant="title" />
      <div className="hotel-reservation-list">
        {Array.from({ length: rows }, (_, index) => (
          <SkeletonBlock key={index} className="hotel-reservation-skeleton" />
        ))}
      </div>
    </div>
  );
}
