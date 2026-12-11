import { cacheLife, cacheTag } from "next/cache";
import {
  getCountries,
  listReferenceCities,
  type CityOption,
  type CountryOption,
} from "@/lib/api";

export async function getCachedCountries(): Promise<CountryOption[]> {
  "use cache";
  cacheTag("reference-countries");
  let countries: CountryOption[] | null = null;
  try {
    countries = await getCountries();
  } catch {
    countries = null;
  }
  if (countries) {
    cacheLife("hours");
  }
  else {
    cacheLife("seconds");
  }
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
  if (cities) {
    cacheLife("hours");
  }
  else {
    cacheLife("seconds");
  }
  return cities ?? [];
}
