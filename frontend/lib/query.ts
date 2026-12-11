export type QueryParams = Record<string, string | number | null | undefined>;

/** Builds a URL with non-empty query parameters. Zero is a valid value. */
export function buildQueryHref(basePath: string, params: QueryParams): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }
  const query = search.toString();
  return query ? `${basePath}?${query}` : basePath;
}

/** Reads the first value of a Next.js search parameter, ignoring whitespace. */
export function readQueryString(
  raw: string | string[] | null | undefined,
  maxLength?: number,
): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = value?.trim() ?? "";
  return maxLength ? trimmed.slice(0, maxLength) : trimmed;
}

/** Parses a 1-indexed page for public lists, defaulting to the first page. */
export function parsePositivePage(raw: string | string[] | null | undefined): number {
  const parsed = Number.parseInt(readQueryString(raw), 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}
