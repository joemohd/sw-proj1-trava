import { SkeletonBlock, SkeletonLine } from "@/components/ui";

export interface ReservationsSkeletonProps {
  rows?: number;
  inline?: boolean;
}

export function ReservationsSkeleton({
  rows = 3,
  inline = false,
}: ReservationsSkeletonProps) {
  if (inline) {
    return (
      <div
        className="hotel-reservation-list"
        role="status"
        aria-busy="true"
        aria-label="Loading reservations"
      >
        {Array.from({ length: rows }, (_, index) => (
          <SkeletonBlock key={index} className="hotel-reservation-skeleton" />
        ))}
      </div>
    );
  }

  return (
    <div
      className="app-container hotel-bookings-page"
      role="status"
      aria-busy="true"
      aria-label="Loading reservations"
    >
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
