"use client";

import { useMemo } from "react";
import { Button, Select } from "@/components/ui";
import type { CityOption } from "@/lib/api";
import { useCities, useCountries } from "../use-reference-data";

export interface CitySelectProps {
  label: string;
  value: string;
  onChange: (cityId: string) => void;
  preferredCountries: string[];
  error?: string;
  hint?: string;
  disabled?: boolean;
}

export function CitySelect({
  label,
  value,
  onChange,
  preferredCountries,
  error,
  hint,
  disabled,
}: CitySelectProps) {
  const cities = useCities();
  const countries = useCountries();

  const groups = useMemo(() => {
    const preferredNames = new Set(
      (countries.data ?? [])
        .filter((country) => preferredCountries.includes(country.code))
        .map((country) => country.name),
    );
    const byCountry = new Map<string, CityOption[]>();
    for (const city of cities.data ?? []) {
      const list = byCountry.get(city.countryName) ?? [];
      list.push(city);
      byCountry.set(city.countryName, list);
    }
    return [...byCountry.entries()]
      .map(([countryName, list]) => ({
        countryName,
        preferred: preferredNames.has(countryName),
        cities: list.sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .sort((a, b) => {
        if (a.preferred === b.preferred) {
          return a.countryName.localeCompare(b.countryName);
        }
        if (a.preferred) {
          return -1;
        }
        return 1;
      });
  }, [cities.data, countries.data, preferredCountries]);

  if (cities.error) {
    return (
      <div className="itn-inline-form" role="alert">
        <p className="itn-form-error">The city list could not be loaded.</p>
        <Button variant="secondary" size="sm" onClick={cities.reload}>
          Try again
        </Button>
      </div>
    );
  }

  let placeholder = "Choose a city";
  if (cities.loading) {
    placeholder = "Loading cities…";
  }

  return (
    <Select
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      hint={hint}
      error={error}
      disabled={disabled || cities.loading}
    >
      {groups.map((group) => (
        <optgroup key={group.countryName} label={group.countryName}>
          {group.cities.map((city) => (
            <option key={city.id} value={city.id}>
              {city.name}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  );
}
