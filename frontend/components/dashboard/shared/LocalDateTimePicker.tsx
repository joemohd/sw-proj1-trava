"use client";

import { useId } from "react";
import { DatePicker, FormField } from "@/components/ui";
import { cn } from "@/lib/cn";

export interface LocalDateTimePickerProps {
  label: string;
  hint?: string;
  error?: string;
  value: string;
  onChange: (value: string) => void;
  minDate?: string;
  disabled?: boolean;
  fieldClassName?: string;
}

export function LocalDateTimePicker({
  label,
  hint,
  error,
  value,
  onChange,
  minDate,
  disabled = false,
  fieldClassName,
}: LocalDateTimePickerProps) {
  const baseId = useId();
  const [datePart = "", rawTime = ""] = value.split("T");
  const timePart = rawTime.slice(0, 5);

  let hintId: string | undefined;
  if (hint) {
    hintId = `${baseId}-hint`;
  }
  const errorId = `${baseId}-error`;
  let activeErrorId: string | undefined;
  if (error) {
    activeErrorId = errorId;
  }
  const describedBy = cn(hintId, activeErrorId) || undefined;

  let ariaInvalid: "true" | undefined;
  if (error) {
    ariaInvalid = "true";
  }

  const handleDateChange = (nextDate: string) => {
    if (!nextDate) {
      onChange("");
      return;
    }
    onChange(`${nextDate}T${timePart || "09:00"}`);
  };

  const handleTimeChange = (nextTime: string) => {
    if (!datePart) {
      return;
    }
    if (!nextTime) {
      onChange(datePart);
      return;
    }
    onChange(`${datePart}T${nextTime.slice(0, 5)}`);
  };

  return (
    <FormField
      label={label}
      htmlFor={`${baseId}-date`}
      hint={hint}
      hintId={hintId}
      error={error}
      errorId={errorId}
      className={fieldClassName}
    >
      <div className="role-datetime-row">
        <DatePicker
          id={`${baseId}-date`}
          value={datePart}
          min={minDate}
          error={error}
          disabled={disabled}
          placeholder="Select date"
          onChange={handleDateChange}
        />
        <input
          id={`${baseId}-time`}
          type="time"
          step={60}
          value={timePart}
          disabled={disabled || !datePart}
          aria-label={`${label} time`}
          aria-invalid={ariaInvalid}
          aria-describedby={describedBy}
          className={cn("input tabular-val", Boolean(error) && "is-invalid")}
          onChange={(e) => handleTimeChange(e.target.value)}
        />
      </div>
    </FormField>
  );
}
