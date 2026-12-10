import { cacheLife, cacheTag } from "next/cache";
import {
  getCountries,
  listReferenceCities,
  type CityOption,
  type CountryOption,
} from "@/lib/api";

/*
 * Server-side cached reference lists (GEN-12) for the public itinerary pages.
 * They change only when the team reseeds, so they are cached for hours. A
 * failure yields an empty list for a short while (country codes then show
 * as-is) so one backend hiccup is not cached for hours. Only one cacheLife
 * call runs per invocation, as the Next.js docs require.
 */

export async function getCachedCountries(): Promise<CountryOption[]> {
  "use cache";
  cacheTag("reference-countries");
  let countries: CountryOption[] | null = null;
  try {
    countries = await getCountries();
  } catch {
    countries = null;
  }
  if (countries) cacheLife("hours");
  else cacheLife("seconds");
  return countries ?? [];
}

export async function getCachedCities(): Promise<CityOption[]> {
  "use cache";
  cacheTag("reference-cities");
  let cities: CityOption[] | null = null;
  try {
    cities = await listReferenceCities();
  } catch {
    cities = null;
  }
  if (cities) cacheLife("hours");
  else cacheLife("seconds");
  return cities ?? [];
}
