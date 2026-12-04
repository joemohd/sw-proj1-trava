"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/cn";

export interface SegmentedOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string = string> {
  name?: string;
  label?: string;
  options: SegmentedOption<T>[];
  value?: T;
  defaultValue?: T;
  onChange?: (value: T) => void;
  className?: string;
}

/**
 * Horizontal segmented radio group for 2–4 mutually exclusive short choices (Hick's Law).
 */
export function SegmentedControl<T extends string = string>({
  name: providedName,
  label,
  options,
  value: controlledValue,
  defaultValue,
  onChange,
  className,
}: SegmentedControlProps<T>) {
  const generatedId = useId();
  const groupName = providedName ?? `segmented-${generatedId}`;
  const labelId = label ? `${generatedId}-label` : undefined;

  const [uncontrolledValue, setUncontrolledValue] = useState<T>(
    defaultValue ?? options[0]?.value,
  );
  const currentValue = controlledValue ?? uncontrolledValue;

  const handleSelect = (next: T) => {
    if (controlledValue === undefined) {
      setUncontrolledValue(next);
    }
    onChange?.(next);
  };

  const control = (
    <div
      className={cn("form-segmented", className)}
      role="radiogroup"
      aria-labelledby={labelId}
    >
      {options.map((option) => (
        <label key={option.value} className="form-segment">
          <input
            type="radio"
            name={groupName}
            value={option.value}
            checked={currentValue === option.value}
            disabled={option.disabled}
            onChange={() => handleSelect(option.value)}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
  );

  if (!label) return control;

  return (
    <div className="field">
      <span className="field-label" id={labelId}>
        {label}
      </span>
      {control}
    </div>
  );
}
