"use client";

import { useState } from "react";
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
  const [draft, setDraft] = useState<string | null>(null);

  if (currencies.error) {
    let inputValue = value;
    if (draft !== null) {
      inputValue = draft;
    }

    return (
      <Input
        id={id}
        label={label}
        value={inputValue}
        onChange={(event) => {
          const normalized = event.target.value
            .replace(/[^a-z]/gi, "")
            .slice(0, 3)
            .toUpperCase();
          if (normalized.length === 3) {
            setDraft(null);
            if (normalized !== value) {
              onChange(normalized);
            }
          } else {
            setDraft(normalized);
          }
        }}
        onBlur={() => {
          if (draft !== null) {
            const committed = draft;
            setDraft(null);
            if (committed !== value) {
              onChange(committed);
            }
          }
        }}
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

  let loadingPlaceholder = "Choose a currency";
  if (currencies.loading) {
    loadingPlaceholder = "Loading currencies…";
  }
  const resolvedPlaceholder = placeholder ?? loadingPlaceholder;

  return (
    <Select
      id={id}
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      options={options}
      placeholder={resolvedPlaceholder}
      hint={hint}
      error={error}
      disabled={disabled || (currencies.loading && options.length === 0)}
      required={required}
      fieldClassName={fieldClassName}
    />
  );
}
