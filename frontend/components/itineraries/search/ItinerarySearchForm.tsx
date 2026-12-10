"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { Button, Input, LinkButton, Select } from "@/components/ui";
import {
  ITINERARY_MAX_DAYS,
  ITINERARY_SEARCH_MAX_LENGTH,
  type CityOption,
  type CountryOption,
} from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { buildItineraryQueryHref } from "../itinerary-helpers";

export interface ItinerarySearchValues {
  q: string;
  country: string;
  cityId: string;
  minDays: string;
  maxDays: string;
}

export interface ItinerarySearchFormProps {
  initial: ItinerarySearchValues;
  countries: CountryOption[];
  cities: CityOption[];
}

type DaysErrors = { minDays?: string; maxDays?: string };

function parseDays(value: string): number | null | "invalid" {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) return "invalid";
  const parsed = Number.parseInt(trimmed, 10);
  return parsed >= 1 && parsed <= ITINERARY_MAX_DAYS ? parsed : "invalid";
}

/** ITN-21: inline checks mirroring the backend (1–60 days, minimum not above maximum). */
function validateDays(minDays: string, maxDays: string): DaysErrors {
  const errors: DaysErrors = {};
  const min = parseDays(minDays);
  const max = parseDays(maxDays);
  const rangeMessage = `Enter a whole number from 1 to ${ITINERARY_MAX_DAYS}.`;
  if (min === "invalid") errors.minDays = rangeMessage;
  if (max === "invalid") errors.maxDays = rangeMessage;
  if (typeof min === "number" && typeof max === "number" && min > max) {
    errors.minDays = "Minimum days cannot be more than maximum days.";
  }
  return errors;
}

/**
 * URL-driven filters for public itineraries (ITN-21): keyword, country,
 * city and trip length. The backend repeats every check (GEN-13).
 */
export function ItinerarySearchForm({ initial, countries, cities }: ItinerarySearchFormProps) {
  const router = useRouter();
  const [values, setValues] = useState<ItinerarySearchValues>(initial);
  const [errors, setErrors] = useState<DaysErrors>({});

  const sortedCountries = useMemo(
    () => [...countries].sort((a, b) => a.name.localeCompare(b.name)),
    [countries],
  );
  const selectedCountry = sortedCountries.find((country) => country.code === values.country);

  // Cities of the chosen country, or every city grouped by country
  const cityGroups = useMemo(() => {
    const visible = selectedCountry
      ? cities.filter((city) => city.countryId === selectedCountry.id)
      : cities;
    const groups = new Map<string, CityOption[]>();
    for (const city of visible) {
      const list = groups.get(city.countryName) ?? [];
      list.push(city);
      groups.set(city.countryName, list);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([countryName, list]) => ({
        countryName,
        cities: list.sort((a, b) => a.name.localeCompare(b.name)),
      }));
  }, [cities, selectedCountry]);

  const hasFilters = Boolean(
    initial.q || initial.country || initial.cityId || initial.minDays || initial.maxDays,
  );

  const update = (patch: Partial<ItinerarySearchValues>) => {
    setValues((previous) => ({ ...previous, ...patch }));
  };

  const handleCountryChange = (code: string) => {
    const country = sortedCountries.find((item) => item.code === code);
    const city = cities.find((item) => item.id === values.cityId);
    // Keep the chosen city only if it belongs to the new country
    const keepCity = !country || (city && city.countryId === country.id);
    update({ country: code, cityId: keepCity ? values.cityId : "" });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validateDays(values.minDays, values.maxDays);
    setErrors(nextErrors);
    if (nextErrors.minDays || nextErrors.maxDays) return;

    router.push(
      buildItineraryQueryHref(ROUTES.itineraries, {
        q: values.q.trim() || undefined,
        country: values.country || undefined,
        cityId: values.cityId || undefined,
        minDays: values.minDays.trim() || undefined,
        maxDays: values.maxDays.trim() || undefined,
      }),
    );
  };

  const handleReset = () => {
    setValues({ q: "", country: "", cityId: "", minDays: "", maxDays: "" });
    setErrors({});
    router.push(ROUTES.itineraries);
  };

  return (
    <form
      role="search"
      aria-label="Search public itineraries"
      className="itn-search"
      onSubmit={handleSubmit}
      noValidate
    >
      <div className="itn-search-grid">
        <Input
          label="Keyword"
          type="search"
          name="q"
          value={values.q}
          onChange={(event) => update({ q: event.target.value })}
          maxLength={ITINERARY_SEARCH_MAX_LENGTH}
          placeholder="Title, country or city"
          fieldClassName="itn-search-keyword"
          disableNativeValidation
        />

        <Select
          label="Country"
          name="country"
          value={values.country}
          onChange={(event) => handleCountryChange(event.target.value)}
        >
          <option value="">Any country</option>
          {sortedCountries.map((country) => (
            <option key={country.code} value={country.code}>
              {country.name}
            </option>
          ))}
        </Select>

        <Select
          label="City"
          name="cityId"
          value={values.cityId}
          onChange={(event) => update({ cityId: event.target.value })}
          hint={selectedCountry && cityGroups.length === 0 ? "No cities listed for this country." : undefined}
        >
          <option value="">Any city</option>
          {cityGroups.map((group) => (
            <optgroup key={group.countryName} label={group.countryName}>
              {group.cities.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>

        <Input
          label="Min days"
          name="minDays"
          inputMode="numeric"
          value={values.minDays}
          onChange={(event) => update({ minDays: event.target.value })}
          onBlur={() => setErrors(validateDays(values.minDays, values.maxDays))}
          placeholder="1"
          error={errors.minDays}
          disableNativeValidation
        />

        <Input
          label="Max days"
          name="maxDays"
          inputMode="numeric"
          value={values.maxDays}
          onChange={(event) => update({ maxDays: event.target.value })}
          onBlur={() => setErrors(validateDays(values.minDays, values.maxDays))}
          placeholder={String(ITINERARY_MAX_DAYS)}
          error={errors.maxDays}
          disableNativeValidation
        />
      </div>

      <div className="itn-search-footer">
        <div className="itn-form-actions">
          <Button type="submit" variant="primary">
            Search
          </Button>
          {hasFilters && (
            <LinkButton tone="quiet" onClick={handleReset}>
              Clear filters
            </LinkButton>
          )}
        </div>
      </div>
    </form>
  );
}
