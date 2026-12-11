import { SkeletonBlock, SkeletonLine } from "@/components/ui";

export interface BookingsSkeletonProps {
  rows?: number;
  inline?: boolean;
}

export function BookingsSkeleton({
  rows = 3,
  inline = false,
}: BookingsSkeletonProps) {
  if (inline) {
    return (
      <div
        className="bookings-list"
        role="status"
        aria-busy="true"
        aria-label="Loading bookings"
      >
        {Array.from({ length: rows }).map((_, index) => (
          <SkeletonBlock key={index} className="bookings-skeleton-card" />
        ))}
      </div>
    );
  }

  return (
    <div
      className="app-container bookings-page"
      role="status"
      aria-busy="true"
      aria-label="Loading bookings"
    >
      <div className="bookings-masthead">
        <div className="bookings-masthead-copy">
          <SkeletonLine variant="short" />
          <SkeletonLine variant="title" />
          <SkeletonLine />
        </div>
      </div>

      <div className="bookings-list">
        {Array.from({ length: rows }).map((_, index) => (
          <SkeletonBlock key={index} className="bookings-skeleton-card" />
        ))}
      </div>
    </div>
  );
}
