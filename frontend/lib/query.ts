export type QueryParams = Record<string, string | number | null | undefined>;

export function buildQueryHref(basePath: string, params: QueryParams): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }
  const query = search.toString();
  if (query) {
    return `${basePath}?${query}`;
  }
  return basePath;
}

export function readQueryString(
  raw: string | string[] | null | undefined,
  maxLength?: number,
): string {
  let value: string | null | undefined;
  if (Array.isArray(raw)) {
    value = raw[0];
  } else {
    value = raw;
  }
  const trimmed = value?.trim() ?? "";
  if (maxLength) {
    return trimmed.slice(0, maxLength);
  }
  return trimmed;
}

export function parsePositivePage(raw: string | string[] | null | undefined): number {
  const parsed = Number.parseInt(readQueryString(raw), 10);
  if (Number.isFinite(parsed) && parsed >= 1) {
    return parsed;
  }
  return 1;
}
