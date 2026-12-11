import { buildQueryHref, type QueryParams } from "@/lib/query";

/**
 * Lightweight, SSR-safe URL query parameter sync for table filters and pagination.
 * Keeps browser URLs shareable and reload-resilient without requiring dynamic Suspense boundaries.
 */

export function readUrlQueryParams(): URLSearchParams {
  if (typeof window === "undefined") return new URLSearchParams();
  return new URLSearchParams(window.location.search);
}

export function syncUrlQueryParams(params: QueryParams): void {
  if (typeof window === "undefined") return;
  const nextUrl = buildQueryHref(window.location.pathname, {
    ...params,
    page: Number(params.page) <= 1 ? undefined : params.page,
  });
  if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
    window.history.replaceState(null, "", nextUrl);
  }
}
