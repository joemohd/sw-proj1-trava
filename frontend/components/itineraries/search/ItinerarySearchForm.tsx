"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type FormEvent } from "react";
import { Button, Input, LinkButton, Select } from "@/components/ui";
import {
  ITINERARY_MAX_DAYS,
  ITINERARY_SEARCH_MAX_LENGTH,
  type CityOption,
  type CountryOption,
} from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { buildQueryHref } from "@/lib/query";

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

interface DaysErrors {
  minDays?: string;
  maxDays?: string;
}

function parseDays(value: string): number | null | "invalid" {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (!/^\d+$/.test(trimmed)) {
    return "invalid";
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (parsed >= 1 && parsed <= ITINERARY_MAX_DAYS) {
    return parsed;
  }
  return "invalid";
}

const MIN_EXCEEDS_MAX_MESSAGE = "Minimum days cannot be more than maximum days.";

function validateDays(minDays: string, maxDays: string): DaysErrors {
  const errors: DaysErrors = {};
  const min = parseDays(minDays);
  const max = parseDays(maxDays);
  const rangeMessage = `Enter a whole number from 1 to ${ITINERARY_MAX_DAYS}.`;
  if (min === "invalid") {
    errors.minDays = rangeMessage;
  }
  if (max === "invalid") {
    errors.maxDays = rangeMessage;
  }
  if (typeof min === "number" && typeof max === "number" && min > max) {
    errors.minDays = MIN_EXCEEDS_MAX_MESSAGE;
  }
  return errors;
}

export function ItinerarySearchForm({ initial, countries, cities }: ItinerarySearchFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [values, setValues] = useState<ItinerarySearchValues>(initial);
  const [errors, setErrors] = useState<DaysErrors>({});

  const sortedCountries = useMemo(
    () => [...countries].sort((a, b) => a.name.localeCompare(b.name)),
    [countries],
  );
  const selectedCountry = sortedCountries.find((country) => country.code === values.country);

  const cityGroups = useMemo(() => {
    let visible: CityOption[];
    if (selectedCountry) {
      visible = cities.filter((city) => city.countryId === selectedCountry.id);
    } else {
      visible = cities;
    }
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
    if ("minDays" in patch || "maxDays" in patch) {
      setErrors((previous) => {
        if (!previous.minDays && !previous.maxDays) {
          return previous;
        }
        const next: DaysErrors = { ...previous };
        if ("minDays" in patch) {
          delete next.minDays;
        }
        if ("maxDays" in patch) {
          delete next.maxDays;
          if (next.minDays === MIN_EXCEEDS_MAX_MESSAGE) {
            delete next.minDays;
          }
        }
        return next;
      });
    }
  };

  const handleCountryChange = (code: string) => {
    const country = sortedCountries.find((item) => item.code === code);
    const city = cities.find((item) => item.id === values.cityId);
    const keepCity = !country || (city && city.countryId === country.id);
    let nextCityId: string;
    if (keepCity) {
      nextCityId = values.cityId;
    } else {
      nextCityId = "";
    }
    update({ country: code, cityId: nextCityId });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validateDays(values.minDays, values.maxDays);
    setErrors(nextErrors);
    if (nextErrors.minDays || nextErrors.maxDays) {
      return;
    }

    const target = buildQueryHref(ROUTES.itineraries, {
      q: values.q.trim() || undefined,
      country: values.country || undefined,
      cityId: values.cityId || undefined,
      minDays: values.minDays.trim() || undefined,
      maxDays: values.maxDays.trim() || undefined,
    });
    startTransition(() => {
      router.push(target);
    });
  };

  const handleReset = () => {
    setValues({ q: "", country: "", cityId: "", minDays: "", maxDays: "" });
    setErrors({});
    startTransition(() => {
      router.push(ROUTES.itineraries);
    });
  };

  let submitStatus: "pending" | "idle" = "idle";
  if (isPending) {
    submitStatus = "pending";
  }

  let cityHint: string | undefined;
  if (selectedCountry && cityGroups.length === 0) {
    cityHint = "No cities listed for this country.";
  }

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
          hint={cityHint}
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
          <Button
            type="submit"
            variant="primary"
            disabled={isPending}
            status={submitStatus}
            pendingLabel="Searching…"
          >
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
