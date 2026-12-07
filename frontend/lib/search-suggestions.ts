import {
  getCountries,
  listAirports,
  searchPublicItineraries,
  type AirportItem,
  type CountryOption,
  type PublicItinerarySummary,
} from "@/lib/api";

export type SearchSuggestionGroup =
  | "Recent"
  | "Airports"
  | "Destinations"
  | "Public itineraries";

export interface SearchSuggestion {
  id: string;
  /** Primary display label (e.g. "Cairo International" or "Santorini"). */
  label: string;
  /** Secondary context line (e.g. "Cairo, Egypt" or "5 days · Japan"). */
  sublabel?: string;
  /** Compact leading code badge (e.g. "CAI", "JP"). */
  code?: string;
  /** Value inserted into the input when selected. */
  value: string;
  /** Optional city/country name for carrying destination across search modes. */
  cityName?: string;
  /** Optional entity ID (e.g. airportId or itineraryId). */
  entityId?: string;
  /** Optional direct navigation href (e.g. jump straight to a public itinerary). */
  href?: string;
  group: SearchSuggestionGroup;
}

export type RecentSearchScope = "flights" | "hotels" | "itineraries";

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_QUERY_CACHE_ENTRIES = 60;
const RECENT_STORAGE_KEY = "trava:recent-searches:v1";
const SESSION_CACHE_PREFIX = "trava:suggest-cache:v1:";

interface TimedCache<T> {
  expiresAt: number;
  value: T;
}

const memoryCache = new Map<string, TimedCache<unknown>>();

function readCache<T>(key: string): T | null {
  const now = Date.now();
  const mem = memoryCache.get(key) as TimedCache<T> | undefined;
  if (mem) {
    if (mem.expiresAt > now) return mem.value;
    memoryCache.delete(key);
  }

  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TimedCache<T>;
    if (parsed.expiresAt > now) {
      memoryCache.set(key, parsed);
      return parsed.value;
    }
    window.sessionStorage.removeItem(`${SESSION_CACHE_PREFIX}${key}`);
  } catch {
    // Ignore storage quota / private-mode errors
  }
  return null;
}

function writeCache<T>(key: string, value: T, persistSession = true): void {
  const entry: TimedCache<T> = {
    expiresAt: Date.now() + CACHE_TTL_MS,
    value,
  };

  if (memoryCache.size >= MAX_QUERY_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, entry);

  if (persistSession && typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(
        `${SESSION_CACHE_PREFIX}${key}`,
        JSON.stringify(entry),
      );
    } catch {
      // Ignore storage quota errors
    }
  }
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
  if (!q) return true;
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
  const cached = readCache<CountryOption[]>("countries");
  if (cached) return cached;

  try {
    const countries = await getCountries({ signal });
    writeCache("countries", countries, true);
    return countries;
  } catch {
    return [];
  }
}

async function getCachedBaseAirports(signal?: AbortSignal): Promise<AirportItem[]> {
  const cached = readCache<AirportItem[]>("airports:base");
  if (cached) return cached;

  try {
    const res = await listAirports({ page: 1 }, { signal });
    writeCache("airports:base", res.items, true);
    return res.items;
  } catch {
    return [];
  }
}

/**
 * Instant synchronous lookup against cached airports for zero-latency UI updates.
 */
export function getCachedAirportMatches(query: string): SearchSuggestion[] {
  const q = normalizeQuery(query);
  const queryCached = q ? readCache<AirportItem[]>(`airports:q:${q}`) : null;
  if (queryCached) {
    return queryCached.slice(0, 6).map(airportToSuggestion);
  }

  const base = readCache<AirportItem[]>("airports:base");
  if (!base) return [];
  return base
    .filter((item) => matchesAirport(item, q))
    .slice(0, 6)
    .map(airportToSuggestion);
}

/**
 * Fetches airport suggestions with 2-tier caching (in-memory + sessionStorage).
 */
export async function fetchAirportSuggestions(
  query: string,
  signal?: AbortSignal,
): Promise<SearchSuggestion[]> {
  const q = normalizeQuery(query);

  if (!q) {
    const base = await getCachedBaseAirports(signal);
    return base.slice(0, 6).map(airportToSuggestion);
  }

  const cacheKey = `airports:q:${q}`;
  const cached = readCache<AirportItem[]>(cacheKey);
  if (cached) {
    return cached.slice(0, 6).map(airportToSuggestion);
  }

  try {
    const res = await listAirports({ search: q, page: 1 }, { signal });
    writeCache(cacheKey, res.items, false);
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
    if (!cityName) continue;
    const key = `city:${cityName.toLowerCase()}`;
    if (seen.has(key)) continue;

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
    if (results.length >= 4) break;
  }

  for (const country of countries) {
    const key = `country:${country.name.toLowerCase()}`;
    if (seen.has(key)) continue;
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
    if (results.length >= 6) break;
  }

  return results;
}

/**
 * Fetches hotel destination suggestions (cities from cached airports + countries).
 */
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
    const cached = readCache<AirportItem[]>(cacheKey);
    if (cached) {
      airports = [...cached, ...baseAirports];
    } else {
      try {
        const res = await listAirports({ search: q, page: 1 }, { signal });
        writeCache(cacheKey, res.items, false);
        airports = [...res.items, ...baseAirports];
      } catch {
        // Fall back to baseAirports
      }
    }
  }

  return buildDestinationSuggestions(airports, countries, q);
}

/**
 * Fetches itinerary suggestions combining matching public itineraries + destinations.
 */
export async function fetchItinerarySuggestions(
  query: string,
  signal?: AbortSignal,
): Promise<SearchSuggestion[]> {
  const q = normalizeQuery(query);
  const cacheKey = `itineraries:q:${q}`;
  const cachedItineraries = readCache<PublicItinerarySummary[]>(cacheKey);

  let itineraries: PublicItinerarySummary[] = cachedItineraries ?? [];
  if (!cachedItineraries) {
    try {
      const page = await searchPublicItineraries(
        q ? { q, page: 1 } : { page: 1 },
        { signal },
      );
      itineraries = page.items;
      writeCache(cacheKey, itineraries, false);
    } catch {
      itineraries = [];
    }
  }

  const itineraryItems: SearchSuggestion[] = itineraries
    .slice(0, 4)
    .map((item) => ({
      id: `itinerary:${item.id}`,
      label: item.title,
      sublabel: `${item.countries.join(", ")} · ${item.dayCount} ${item.dayCount === 1 ? "day" : "days"}`,
      value: item.title,
      entityId: item.id,
      href: `/itineraries/${item.id}`,
      group: "Public itineraries",
    }));

  const destinations = (await fetchHotelDestinationSuggestions(q, signal)).slice(
    0,
    Math.max(2, 6 - itineraryItems.length),
  );

  return [...itineraryItems, ...destinations];
}

/**
 * Pre-warms reference caches (base airports + countries) quietly on idle/focus.
 */
export function warmSearchCaches(): void {
  void getCachedBaseAirports();
  void getCachedCountries();
}

/**
 * Reads recent search entries for a given search mode from localStorage.
 */
export function getRecentSearches(scope: RecentSearchScope): SearchSuggestion[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<
      Record<RecentSearchScope, SearchSuggestion[]>
    >;
    const items = parsed[scope];
    return Array.isArray(items) ? items.slice(0, 4) : [];
  } catch {
    return [];
  }
}

/**
 * Persists a recent search entry for empty-focus recognition.
 */
export function saveRecentSearch(
  scope: RecentSearchScope,
  entry: Omit<SearchSuggestion, "group">,
): void {
  if (typeof window === "undefined" || !entry.value.trim()) return;
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    const parsed: Partial<Record<RecentSearchScope, SearchSuggestion[]>> = raw
      ? (JSON.parse(raw) as Partial<
          Record<RecentSearchScope, SearchSuggestion[]>
        >)
      : {};
    const existing = Array.isArray(parsed[scope]) ? parsed[scope] : [];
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
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}
