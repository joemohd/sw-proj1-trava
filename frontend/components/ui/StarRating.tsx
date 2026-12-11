import { cn } from "@/lib/cn";

export interface StarRatingProps {
  /** Number of filled stars (clamped to 0..max). */
  value: number;
  /** Maximum star count (defaults to 5). */
  max?: number;
  /** Accessible text equivalent (e.g. "4-star hotel" or "Rated 5 out of 5"). */
  label: string;
  className?: string;
}

/**
 * Accessible star-rating display (HTL-02 star class, HTL-23 guest reviews).
 * Uses `role="img"` so `aria-label` is announced reliably by screen readers.
 */
export function StarRating({
  value,
  max = 5,
  label,
  className,
}: StarRatingProps) {
  const filled = Math.max(0, Math.min(max, Math.round(value)));
  const empty = Math.max(0, max - filled);
  return (
    <span className={cn("ui-star-rating", className)} role="img" aria-label={label}>
      <span aria-hidden="true">{"★".repeat(filled)}</span>
      {empty > 0 && (
        <span aria-hidden="true" className="ui-star-rating-empty">
          {"★".repeat(empty)}
        </span>
      )}
    </span>
  );
}
