import { buildQueryHref, type QueryParams } from "@/lib/query";

export function readUrlQueryParams(): URLSearchParams {
  if (typeof window === "undefined") {
    return new URLSearchParams();
  }
  return new URLSearchParams(window.location.search);
}

export function syncUrlQueryParams(params: QueryParams): void {
  if (typeof window === "undefined") {
    return;
  }
  let pageParam: QueryParams["page"] = params.page;
  if (Number(params.page) <= 1) {
    pageParam = undefined;
  }
  const nextUrl = buildQueryHref(window.location.pathname, {
    ...params,
    page: pageParam,
  });
  if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
    window.history.replaceState(null, "", nextUrl);
  }
}
