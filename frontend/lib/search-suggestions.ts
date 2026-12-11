import {
  getCountries,
  listAirports,
  searchPublicItineraries,
  type AirportItem,
  type CountryOption,
  type PublicItinerarySummary,
} from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import {
  RECENT_SEARCHES_STORAGE_KEY,
  readSessionCache,
  writeSessionCache,
} from "@/lib/session-cache";

type SearchSuggestionGroup =
  | "Recent"
  | "Airports"
  | "Destinations"
  | "Public itineraries";

export interface SearchSuggestion {
  id: string;
  label: string;
  sublabel?: string;
  code?: string;
  value: string;
  cityName?: string;
  entityId?: string;
  href?: string;
  group: SearchSuggestionGroup;
}

export type RecentSearchScope = "flights" | "hotels" | "itineraries";

const SUGGEST_CACHE_TTL_MS = 15 * 60 * 1000;
const SUGGEST_KEY_PREFIX = "suggest:";

function readSuggestCache<T>(key: string): T | null {
  return readSessionCache<T>(`${SUGGEST_KEY_PREFIX}${key}`);
}

function writeSuggestCache<T>(
  key: string,
  value: T,
  persistSession = true,
): void {
  writeSessionCache(
    `${SUGGEST_KEY_PREFIX}${key}`,
    value,
    SUGGEST_CACHE_TTL_MS,
    persistSession,
  );
}

function normalizeQuery(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, " ");
}

function airportToSuggestion(airport: AirportItem): SearchSuggestion {
  const locationParts = [airport.city?.name, airport.country?.name].filter(
    Boolean,
  );
  return {
    id: `airport:${airport.id}`,
    code: airport.iataCode,
    label: airport.name,
    sublabel: locationParts.join(", ") || undefined,
    value: airport.iataCode,
    cityName: airport.city?.name ?? airport.country?.name ?? airport.iataCode,
    entityId: airport.id,
    group: "Airports",
  };
}

function matchesAirport(airport: AirportItem, q: string): boolean {
  if (!q) {
    return true;
  }
  const haystack = [
    airport.iataCode,
    airport.name,
    airport.city?.name ?? "",
    airport.country?.name ?? "",
    airport.country?.code ?? "",
  ]
    .join(" ")
    .toLowerCase();
  return q.split(" ").every((token) => haystack.includes(token));
}

async function getCachedCountries(signal?: AbortSignal): Promise<CountryOption[]> {
  const cached = readSuggestCache<CountryOption[]>("countries");
  if (cached) {
    return cached;
  }

  try {
    const countries = await getCountries({ signal });
    writeSuggestCache("countries", countries, true);
    return countries;
  } catch {
    return [];
  }
}

async function getCachedBaseAirports(signal?: AbortSignal): Promise<AirportItem[]> {
  const cached = readSuggestCache<AirportItem[]>("airports:base");
  if (cached) {
    return cached;
  }

  try {
    const res = await listAirports({ page: 1 }, { signal });
    writeSuggestCache("airports:base", res.items, true);
    return res.items;
  } catch {
    return [];
  }
}

function getCachedAirportMatches(query: string): SearchSuggestion[] {
  const q = normalizeQuery(query);
  let queryCached: AirportItem[] | null = null;
  if (q) {
    queryCached = readSuggestCache<AirportItem[]>(`airports:q:${q}`);
  }
  if (queryCached) {
    return queryCached.slice(0, 6).map(airportToSuggestion);
  }

  const base = readSuggestCache<AirportItem[]>("airports:base");
  if (!base) {
    return [];
  }
  return base
    .filter((item) => matchesAirport(item, q))
    .slice(0, 6)
    .map(airportToSuggestion);
}

async function fetchAirportSuggestions(
  query: string,
  signal?: AbortSignal,
): Promise<SearchSuggestion[]> {
  const q = normalizeQuery(query);

  if (!q) {
    const base = await getCachedBaseAirports(signal);
    return base.slice(0, 6).map(airportToSuggestion);
  }

  const cacheKey = `airports:q:${q}`;
  const cached = readSuggestCache<AirportItem[]>(cacheKey);
  if (cached) {
    return cached.slice(0, 6).map(airportToSuggestion);
  }

  try {
    const res = await listAirports({ search: q, page: 1 }, { signal });
    writeSuggestCache(cacheKey, res.items, false);
    return res.items.slice(0, 6).map(airportToSuggestion);
  } catch {
    return getCachedAirportMatches(q);
  }
}

function buildDestinationSuggestions(
  airports: AirportItem[],
  countries: CountryOption[],
  q: string,
): SearchSuggestion[] {
  const seen = new Set<string>();
  const results: SearchSuggestion[] = [];

  for (const airport of airports) {
    const cityName = airport.city?.name?.trim();
    if (!cityName) {
      continue;
    }
    const key = `city:${cityName.toLowerCase()}`;
    if (seen.has(key)) {
      continue;
    }

    const countryName = airport.country?.name ?? "";
    const haystack = `${cityName} ${countryName} ${airport.iataCode}`.toLowerCase();
    if (q && !q.split(" ").every((token) => haystack.includes(token))) {
      continue;
    }

    seen.add(key);
    results.push({
      id: key,
      label: cityName,
      sublabel: countryName || "City",
      code: airport.country?.code,
      value: cityName,
      cityName,
      group: "Destinations",
    });
    if (results.length >= 4) {
      break;
    }
  }

  for (const country of countries) {
    const key = `country:${country.name.toLowerCase()}`;
    if (seen.has(key)) {
      continue;
    }
    const haystack = `${country.name} ${country.code}`.toLowerCase();
    if (q && !q.split(" ").every((token) => haystack.includes(token))) {
      continue;
    }

    seen.add(key);
    results.push({
      id: key,
      label: country.name,
      sublabel: "Country",
      code: country.code,
      value: country.name,
      cityName: country.name,
      group: "Destinations",
    });
    if (results.length >= 6) {
      break;
    }
  }

  return results;
}

export async function fetchHotelDestinationSuggestions(
  query: string,
  signal?: AbortSignal,
): Promise<SearchSuggestion[]> {
  const q = normalizeQuery(query);
  const [baseAirports, countries] = await Promise.all([
    getCachedBaseAirports(signal),
    getCachedCountries(signal),
  ]);

  let airports = baseAirports;
  if (q.length >= 2) {
    const cacheKey = `airports:q:${q}`;
    const cached = readSuggestCache<AirportItem[]>(cacheKey);
    if (cached) {
      airports = [...cached, ...baseAirports];
    } else {
      try {
        const res = await listAirports({ search: q, page: 1 }, { signal });
        writeSuggestCache(cacheKey, res.items, false);
        airports = [...res.items, ...baseAirports];
      } catch {
      }
    }
  }

  return buildDestinationSuggestions(airports, countries, q);
}

async function fetchItinerarySuggestions(
  query: string,
  signal?: AbortSignal,
): Promise<SearchSuggestion[]> {
  const q = normalizeQuery(query);
  const cacheKey = `itineraries:q:${q}`;
  const cachedItineraries = readSuggestCache<PublicItinerarySummary[]>(cacheKey);

  let itineraries: PublicItinerarySummary[] = cachedItineraries ?? [];
  if (!cachedItineraries) {
    try {
      let page: Awaited<ReturnType<typeof searchPublicItineraries>>;
      if (q) {
        page = await searchPublicItineraries({ q, page: 1 }, { signal });
      } else {
        page = await searchPublicItineraries({ page: 1 }, { signal });
      }
      itineraries = page.items;
      writeSuggestCache(cacheKey, itineraries, false);
    } catch {
      itineraries = [];
    }
  }

  const itineraryItems: SearchSuggestion[] = itineraries
    .slice(0, 4)
    .map((item) => {
      let dayUnit = "days";
      if (item.dayCount === 1) {
        dayUnit = "day";
      }
      return {
        id: `itinerary:${item.id}`,
        label: item.title,
        sublabel: `${item.countries.join(", ")} · ${item.dayCount} ${dayUnit}`,
        value: item.title,
        entityId: item.id,
        href: `${ROUTES.itineraries}/${item.id}`,
        group: "Public itineraries",
      };
    });

  const destinations = (await fetchHotelDestinationSuggestions(q, signal)).slice(
    0,
    Math.max(2, 6 - itineraryItems.length),
  );

  return [...itineraryItems, ...destinations];
}

function warmSearchCaches(): void {
  void getCachedBaseAirports();
  void getCachedCountries();
}

export function getRecentSearches(scope: RecentSearchScope): SearchSuggestion[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as Partial<
      Record<RecentSearchScope, SearchSuggestion[]>
    >;
    const items = parsed[scope];
    if (Array.isArray(items)) {
      return items.slice(0, 4);
    }
    return [];
  } catch {
    return [];
  }
}

export function saveRecentSearch(
  scope: RecentSearchScope,
  entry: Omit<SearchSuggestion, "group">,
): void {
  if (typeof window === "undefined" || !entry.value.trim()) {
    return;
  }
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    let parsed: Partial<Record<RecentSearchScope, SearchSuggestion[]>> = {};
    if (raw) {
      parsed = JSON.parse(raw) as Partial<
        Record<RecentSearchScope, SearchSuggestion[]>
      >;
    }
    let existing: SearchSuggestion[] = [];
    const scopeItems = parsed[scope];
    if (Array.isArray(scopeItems)) {
      existing = scopeItems;
    }
    const normalizedVal = entry.value.trim().toLowerCase();
    const deduped = existing.filter(
      (item) => item.value.trim().toLowerCase() !== normalizedVal,
    );
    const next: SearchSuggestion[] = [
      {
        ...entry,
        id: `recent:${scope}:${normalizedVal}`,
        group: "Recent" as const,
      },
      ...deduped,
    ].slice(0, 4);

    parsed[scope] = next;
    window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
  }
}
