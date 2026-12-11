"use client";

import { useId, useMemo } from "react";
import { Button, FieldError, Select } from "@/components/ui";
import { useCountries } from "./use-reference-data";

export interface CountryPickerProps {
  value: string[];
  onChange: (codes: string[]) => void;
  error?: string;
  disabled?: boolean;
  label?: string;
}

export function CountryPicker({
  value,
  onChange,
  error,
  disabled,
  label = "Countries",
}: CountryPickerProps) {
  const countries = useCountries();
  const errorId = useId();

  const sorted = useMemo(
    () => [...(countries.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [countries.data],
  );
  const names = useMemo(() => new Map(sorted.map((country) => [country.code, country.name])), [sorted]);
  const available = sorted.filter((country) => !value.includes(country.code));

  if (countries.error) {
    return (
      <div className="itn-inline-form" role="alert">
        <p className="itn-form-error">The country list could not be loaded.</p>
        <Button variant="secondary" size="sm" onClick={countries.reload}>
          Try again
        </Button>
      </div>
    );
  }

  let selectPlaceholder = "Add a country";
  if (countries.loading) {
    selectPlaceholder = "Loading countries…";
  }
  let describedBy: string | undefined;
  if (error) {
    describedBy = errorId;
  }

  return (
    <div className="grid gap-2">
      <Select
        label={label}
        value=""
        onChange={(event) => {
          const code = event.target.value;
          if (code && !value.includes(code)) {
            onChange([...value, code]);
          }
        }}
        placeholder={selectPlaceholder}
        hint="Pick every country the trip visits."
        disabled={disabled || countries.loading}
        aria-describedby={describedBy}
        invalid={Boolean(error)}
      >
        {available.map((country) => (
          <option key={country.code} value={country.code}>
            {country.name}
          </option>
        ))}
      </Select>

      {value.length > 0 && (
        <ul className="itn-chip-list" aria-label="Chosen countries">
          {value.map((code) => {
            const name = names.get(code) ?? code;
            return (
              <li key={code} className="itn-chip">
                {name}
                <button
                  type="button"
                  className="itn-chip-remove"
                  aria-label={`Remove ${name}`}
                  disabled={disabled}
                  onClick={() => onChange(value.filter((item) => item !== code))}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <FieldError id={errorId} message={error} />
    </div>
  );
}
