import { SERVER_API_URL } from "./config";

export class ApiError extends Error {
  readonly status: number;
  readonly data: unknown;
  readonly messages: string[];

  constructor(status: number, message: string, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
    this.messages = extractErrorMessages(data, message);
  }
}

interface ErrorMessagePayload {
  message: unknown;
}

function extractErrorMessages(data: unknown, fallback: string): string[] {
  if (typeof data === "object" && data !== null && "message" in data) {
    const msg = (data as ErrorMessagePayload).message;
    if (Array.isArray(msg)) {
      const strings = msg.filter((item): item is string => typeof item === "string" && item.length > 0);
      if (strings.length > 0) {
        return strings;
      }
    }
    if (typeof msg === "string" && msg.length > 0) {
      return [msg];
    }
  }
  return [fallback];
}

export interface ApiFetchOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  /** Session checks distinguish a failed refresh service from refused credentials. */
  surfaceRefreshFailure?: boolean;
  /** Optional query parameters appended to the request path. */
  params?: Record<string, string | number | boolean | undefined | null>;
}

function normalizeApiPath(path: string): string {
  if (path.startsWith("/api")) {
    return path;
  }
  if (path.startsWith("/")) {
    return `/api${path}`;
  }
  return `/api/${path}`;
}

function buildUrl(
  path: string,
  params?: ApiFetchOptions["params"],
): string {
  const normalizedPath = normalizeApiPath(path);

  let base = "";
  if (typeof window === "undefined") {
    base = SERVER_API_URL;
  }
  const searchParams = new URLSearchParams();

  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== "") {
        searchParams.set(key, String(value));
      }
    }
  }

  const query = searchParams.toString();
  let querySuffix = "";
  if (query) {
    querySuffix = `?${query}`;
  }
  return `${base}${normalizedPath}${querySuffix}`;
}

function extractErrorMessage(data: unknown, fallback: string): string {
  return extractErrorMessages(data, fallback).join(", ");
}

const AUTH_ENDPOINTS_WITHOUT_REFRESH = [
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/refresh",
  "/api/auth/logout",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/auth/verify-email",
];

type RefreshOutcome = "refreshed" | "rejected" | "unavailable";

let refreshPromise: Promise<RefreshOutcome> | null = null;

function shouldAttemptRefresh(path: string): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  const normalized = normalizeApiPath(path);
  const pathname = normalized.split("?")[0];
  return !AUTH_ENDPOINTS_WITHOUT_REFRESH.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Deduplicates concurrent 401 refresh attempts so refresh-token rotation
 * does not revoke a newly issued session when parallel requests fail together.
 */
async function ensureSessionRefreshed(): Promise<RefreshOutcome> {
  if (!refreshPromise) {
    refreshPromise = fetch(buildUrl("/auth/refresh"), {
      method: "POST",
      credentials: "include",
    })
      .then((res): RefreshOutcome => {
        if (res.ok) return "refreshed";
        if (res.status === 401 || res.status === 403) return "rejected";
        return "unavailable";
      })
      .catch((): RefreshOutcome => "unavailable")
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiFetch<T>(
  path: string,
  { body, params, headers, surfaceRefreshFailure, ...init }: ApiFetchOptions = {},
): Promise<T> {
  const isFormData =
    typeof FormData !== "undefined" && body instanceof FormData;

  const resolvedHeaders = new Headers(headers);
  if (!isFormData && body !== undefined && !resolvedHeaders.has("Content-Type")) {
    resolvedHeaders.set("Content-Type", "application/json");
  }

  const url = buildUrl(path, params);
  let resolvedBody: BodyInit | undefined;
  if (body !== undefined) {
    if (isFormData) {
      resolvedBody = body;
    } else {
      resolvedBody = JSON.stringify(body);
    }
  }

  const requestInit: RequestInit = {
    ...init,
    credentials: "include",
    headers: resolvedHeaders,
    body: resolvedBody,
  };

  let response = await fetch(url, requestInit);

  if (response.status === 401 && shouldAttemptRefresh(path)) {
    const refresh = await ensureSessionRefreshed();
    if (refresh === "refreshed") {
      response = await fetch(url, requestInit);
    } else if (refresh === "unavailable" && surfaceRefreshFailure) {
      throw new ApiError(503, "The session could not be checked right now.");
    }
  }

  const contentType = response.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  let data: unknown;
  if (isJson) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    throw new ApiError(
      response.status,
      extractErrorMessage(data, response.statusText || "Request failed"),
      data,
    );
  }

  return data as T;
}

export async function apiFetchBlob(
  path: string,
  { params, headers, ...init }: Omit<ApiFetchOptions, "body"> = {},
  fallbackError = "Download failed.",
): Promise<Blob> {
  const url = buildUrl(path, params);
  const requestInit: RequestInit = {
    ...init,
    credentials: "include",
    headers: new Headers(headers),
  };

  let response = await fetch(url, requestInit);

  if (response.status === 401 && shouldAttemptRefresh(path)) {
    const refreshed = await ensureSessionRefreshed();
    if (refreshed) {
      response = await fetch(url, requestInit);
    }
  }

  if (!response.ok) {
    const contentType = response.headers.get("content-type") ?? "";
    let data: unknown = null;
    if (contentType.includes("application/json")) {
      data = await response.json().catch(() => null);
    }
    throw new ApiError(
      response.status,
      extractErrorMessage(data, response.statusText || fallbackError),
      data,
    );
  }

  return response.blob();
}
