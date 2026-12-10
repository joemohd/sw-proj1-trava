import { SkeletonBlock, SkeletonLine } from "@/components/ui";

export function BookingsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div
      className="app-container bookings-page"
      role="status"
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
