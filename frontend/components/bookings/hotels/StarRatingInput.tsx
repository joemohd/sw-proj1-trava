"use client";

import { useId } from "react";
import { FieldError } from "@/components/ui";

export interface StarRatingInputProps {
  value: number | null;
  onChange: (rating: number) => void;
  error?: string;
  disabled?: boolean;
}

const RATINGS = [1, 2, 3, 4, 5] as const;

/**
 * 1–5 star rating as a native radio group (HTL-23): arrow keys move between
 * stars, each option has a text label, and the error is announced (GEN-02).
 */
export function StarRatingInput({ value, onChange, error, disabled }: StarRatingInputProps) {
  const name = useId();
  const errorId = `${name}-error`;
  return (
    <fieldset
      className="hotel-star-input"
      aria-describedby={error ? errorId : undefined}
      aria-invalid={error ? true : undefined}
      disabled={disabled}
    >
      <legend className="field-label">Your rating</legend>
      <div className="hotel-star-options">
        {RATINGS.map((rating) => (
          <label key={rating} className="hotel-star-option" data-filled={value !== null && rating <= value}>
            <input
              type="radio"
              name={name}
              value={rating}
              checked={value === rating}
              onChange={() => onChange(rating)}
              className="sr-only"
            />
            <span aria-hidden="true">★</span>
            <span className="sr-only">
              {rating} {rating === 1 ? "star" : "stars"}
            </span>
          </label>
        ))}
        <span className="hotel-star-value" aria-hidden="true">
          {value ? `${value} / 5` : "Not rated"}
        </span>
      </div>
      {error && <FieldError id={errorId} message={error} />}
    </fieldset>
  );
}
