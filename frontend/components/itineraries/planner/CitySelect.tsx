"use client";

import { useMemo } from "react";
import { Button, Select } from "@/components/ui";
import type { CityOption } from "@/lib/api";
import { useCities, useCountries } from "../use-reference-data";

export interface CitySelectProps {
  label: string;
  value: string;
  onChange: (cityId: string) => void;
  /** ISO-2 codes of the itinerary; their cities are listed first. */
  preferredCountries: string[];
  error?: string;
  hint?: string;
  disabled?: boolean;
}

/**
 * ITN-05, ITN-16: a city from the shared city list (GEN-12), grouped by
 * country, with the itinerary's own countries first.
 */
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
      .sort((a, b) =>
        a.preferred === b.preferred
          ? a.countryName.localeCompare(b.countryName)
          : a.preferred
            ? -1
            : 1,
      );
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

  return (
    <Select
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={cities.loading ? "Loading cities…" : "Choose a city"}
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
