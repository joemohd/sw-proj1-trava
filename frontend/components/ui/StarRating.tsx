import { cn } from "@/lib/cn";

export interface StarRatingProps {
  value: number;
  max?: number;
  label: string;
  className?: string;
}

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
