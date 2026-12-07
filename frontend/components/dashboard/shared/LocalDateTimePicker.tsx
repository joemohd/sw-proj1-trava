"use client";

import { useId } from "react";
import { DatePicker, FormField } from "@/components/ui";
import { DropdownSelect } from "./DropdownSelect";

const TIME_OPTIONS = Array.from({ length: 96 }, (_, idx) => {
  const hours = String(Math.floor(idx / 4)).padStart(2, "0");
  const mins = String((idx % 4) * 15).padStart(2, "0");
  const val = `${hours}:${mins}`;
  return { value: val, label: val };
});

export interface LocalDateTimePickerProps {
  label: string;
  hint?: string;
  error?: string;
  /** Local ISO value `YYYY-MM-DDTHH:mm` (or empty string). */
  value: string;
  onChange: (value: string) => void;
  minDate?: string;
  disabled?: boolean;
  fieldClassName?: string;
}

/**
 * Trava-branded local date + 24-hour time picker combining Trava's `DatePicker`
 * and `DropdownSelect` (replacing native OS `datetime-local` popups).
 */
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

  const timeOptions =
    timePart && !TIME_OPTIONS.some((t) => t.value === timePart)
      ? [{ value: timePart, label: timePart }, ...TIME_OPTIONS]
      : TIME_OPTIONS;

  const handleDateChange = (nextDate: string) => {
    if (!nextDate) {
      onChange("");
      return;
    }
    onChange(`${nextDate}T${timePart || "09:00"}`);
  };

  const handleTimeChange = (nextTime: string) => {
    if (!datePart) return;
    onChange(`${datePart}T${nextTime}`);
  };

  return (
    <FormField
      label={label}
      htmlFor={`${baseId}-date`}
      hint={hint}
      error={error}
      className={fieldClassName}
    >
      <div className="role-datetime-row">
        <DatePicker
          id={`${baseId}-date`}
          value={datePart}
          min={minDate}
          disabled={disabled}
          placeholder="Select date"
          onChange={handleDateChange}
        />
        <DropdownSelect
          id={`${baseId}-time`}
          value={timePart}
          options={timeOptions}
          placeholder="Time"
          disabled={disabled || !datePart}
          align="end"
          onChange={handleTimeChange}
        />
      </div>
    </FormField>
  );
}
