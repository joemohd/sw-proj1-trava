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

export function StarRatingInput({ value, onChange, error, disabled }: StarRatingInputProps) {
  const name = useId();
  const errorId = `${name}-error`;

  let describedBy: string | undefined;
  let ariaInvalid: true | undefined;
  if (error) {
    describedBy = errorId;
    ariaInvalid = true;
  }

  let ratingDisplay = "Not rated";
  if (value) {
    ratingDisplay = `${value} / 5`;
  }

  return (
    <fieldset
      className="hotel-star-input"
      aria-describedby={describedBy}
      aria-invalid={ariaInvalid}
      disabled={disabled}
    >
      <legend className="field-label">Your rating</legend>
      <div className="hotel-star-options">
        {RATINGS.map((rating) => {
          let starUnit = "stars";
          if (rating === 1) {
            starUnit = "star";
          }
          return (
            <label key={rating} className="hotel-star-option">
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
                {rating} {starUnit}
              </span>
            </label>
          );
        })}
        <span className="hotel-star-value" aria-hidden="true">
          {ratingDisplay}
        </span>
      </div>
      {error && <FieldError id={errorId} message={error} />}
    </fieldset>
  );
}
