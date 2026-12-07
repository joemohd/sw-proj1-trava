/**
 * Lightweight, SSR-safe URL query parameter sync for table filters and pagination.
 * Keeps browser URLs shareable and reload-resilient without requiring dynamic Suspense boundaries.
 */

export function readUrlQueryParams(): URLSearchParams {
  if (typeof window === "undefined") return new URLSearchParams();
  return new URLSearchParams(window.location.search);
}

export function syncUrlQueryParams(
  params: Record<string, string | number | undefined | null>,
): void {
  if (typeof window === "undefined") return;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (key === "page" && Number(value) <= 1) continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  const nextUrl = `${window.location.pathname}${query ? `?${query}` : ""}`;
  if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
    window.history.replaceState(null, "", nextUrl);
  }
}
