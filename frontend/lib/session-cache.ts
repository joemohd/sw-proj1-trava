const CACHE_PREFIX = "trava:cache:v1:";
const STATE_PREFIX = "trava:ui-state:v1:";
export const RECENT_SEARCHES_STORAGE_KEY = "trava:recent-searches:v1";
const DEFAULT_TTL_MS = 5 * 60 * 1000; // 5 minutes

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

/**
 * Reads a cached value from memory or `sessionStorage` (returns `null` if missing or expired).
 */
export function readSessionCache<T>(key: string): T | null {
  const now = Date.now();
  const mem = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (mem) {
    if (mem.expiresAt > now) return mem.value;
    memoryCache.delete(key);
  }

  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (
      parsed &&
      typeof parsed.expiresAt === "number" &&
      parsed.expiresAt > now
    ) {
      memoryCache.set(key, parsed);
      return parsed.value;
    }
    window.sessionStorage.removeItem(`${CACHE_PREFIX}${key}`);
  } catch {
    // Ignore storage / parse errors
  }
  return null;
}

/**
 * Writes a value to the in-memory cache and optionally `sessionStorage` with a TTL.
 */
export function writeSessionCache<T>(
  key: string,
  value: T,
  ttlMs: number = DEFAULT_TTL_MS,
  persistSession = true,
): void {
  const entry: CacheEntry<T> = {
    value,
    expiresAt: Date.now() + ttlMs,
  };
  memoryCache.set(key, entry);

  if (!persistSession || typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      `${CACHE_PREFIX}${key}`,
      JSON.stringify(entry),
    );
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

/**
 * Removes a single key (or all keys matching a prefix) from the session cache.
 */
export function invalidateSessionCache(prefix?: string): void {
  for (const key of memoryCache.keys()) {
    if (!prefix || key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }

  if (typeof window === "undefined") return;
  try {
    const fullPrefix = prefix ? `${CACHE_PREFIX}${prefix}` : CACHE_PREFIX;
    for (let i = window.sessionStorage.length - 1; i >= 0; i -= 1) {
      const storageKey = window.sessionStorage.key(i);
      if (storageKey && storageKey.startsWith(fullPrefix)) {
        window.sessionStorage.removeItem(storageKey);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Clears all cached API data and persisted UI state (call on login/logout so
 * switching accounts never leaks stale state).
 */
export function clearAllSessionState(): void {
  invalidateSessionCache();
  if (typeof window === "undefined") return;
  try {
    for (let i = window.sessionStorage.length - 1; i >= 0; i -= 1) {
      const storageKey = window.sessionStorage.key(i);
      if (storageKey && storageKey.startsWith(STATE_PREFIX)) {
        window.sessionStorage.removeItem(storageKey);
      }
    }
    window.localStorage.removeItem(RECENT_SEARCHES_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function readUiState<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.sessionStorage.getItem(`${STATE_PREFIX}${key}`);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeUiState<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      `${STATE_PREFIX}${key}`,
      JSON.stringify(value),
    );
  } catch {
    // Ignore storage quota / private-mode errors
  }
}
