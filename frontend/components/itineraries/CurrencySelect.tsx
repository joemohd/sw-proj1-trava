"use client";

import { Input, Select, type SelectOption } from "@/components/ui";
import { useCurrencies } from "./use-reference-data";

export interface CurrencySelectProps {
  label: string;
  value: string;
  onChange: (code: string) => void;
  error?: string;
  hint?: string;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  id?: string;
  fieldClassName?: string;
}

/**
 * ITN-14, ITN-16, ITN-18: picks one of the seeded currencies the backend
 * accepts. If the list cannot be loaded it falls back to a 3-letter code
 * field; the backend still rejects unsupported codes (GEN-13).
 */
export function CurrencySelect({
  label,
  value,
  onChange,
  error,
  hint,
  disabled,
  required,
  placeholder,
  id,
  fieldClassName,
}: CurrencySelectProps) {
  const currencies = useCurrencies();

  if (currencies.error) {
    return (
      <Input
        id={id}
        label={label}
        value={value}
        onChange={(event) =>
          onChange(event.target.value.replace(/[^a-z]/gi, "").slice(0, 3).toUpperCase())
        }
        maxLength={3}
        autoComplete="off"
        spellCheck={false}
        placeholder="USD"
        hint={hint ?? "The currency list is unavailable. Enter a 3-letter code."}
        error={error}
        disabled={disabled}
        required={required}
        disableNativeValidation
        fieldClassName={fieldClassName}
      />
    );
  }

  const options: SelectOption[] = (currencies.data ?? []).map((currency) => ({
    value: currency.code,
    label: `${currency.code} · ${currency.name}`,
  }));
  if (value && !options.some((option) => option.value === value)) {
    options.unshift({ value, label: value });
  }

  return (
    <Select
      id={id}
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      options={options}
      placeholder={placeholder ?? (currencies.loading ? "Loading currencies…" : "Choose a currency")}
      hint={hint}
      error={error}
      disabled={disabled || (currencies.loading && options.length === 0)}
      required={required}
      fieldClassName={fieldClassName}
    />
  );
}
