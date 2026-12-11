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

function extractErrorMessages(data: unknown, fallback: string): string[] {
  if (typeof data === "object" && data !== null && "message" in data) {
    const msg = (data as { message: unknown }).message;
    if (Array.isArray(msg)) {
      const strings = msg.filter((item): item is string => typeof item === "string" && item.length > 0);
      if (strings.length > 0) return strings;
    }
    if (typeof msg === "string" && msg.length > 0) return [msg];
  }
  return [fallback];
}

export interface ApiFetchOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  /** Optional query parameters appended to the request path. */
  params?: Record<string, string | number | boolean | undefined | null>;
}

function buildUrl(
  path: string,
  params?: ApiFetchOptions["params"],
): string {
  const normalizedPath = path.startsWith("/api")
    ? path
    : `/api${path.startsWith("/") ? path : `/${path}`}`;

  // Browser requests use the same-origin Next.js rewrite (/api/* -> backend)
  // so HttpOnly auth cookies work without cross-origin issues.
  // Server-side requests hit the backend origin directly.
  const base = typeof window === "undefined" ? SERVER_API_URL : "";
  const searchParams = new URLSearchParams();

  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== "") {
        searchParams.set(key, String(value));
      }
    }
  }

  const query = searchParams.toString();
  return `${base}${normalizedPath}${query ? `?${query}` : ""}`;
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

let refreshPromise: Promise<boolean> | null = null;

function shouldAttemptRefresh(path: string): boolean {
  if (typeof window === "undefined") return false;
  const normalized = path.startsWith("/api")
    ? path
    : `/api${path.startsWith("/") ? path : `/${path}`}`;
  const pathname = normalized.split("?")[0];
  return !AUTH_ENDPOINTS_WITHOUT_REFRESH.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Deduplicates concurrent 401 refresh attempts so refresh-token rotation
 * does not revoke a newly issued session when parallel requests fail together.
 */
async function ensureSessionRefreshed(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch(buildUrl("/auth/refresh"), {
      method: "POST",
      credentials: "include",
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

/**
 * Shared typed fetch wrapper for communicating with the NestJS backend.
 * Works seamlessly in both Server Components and Client Components.
 */
export async function apiFetch<T>(
  path: string,
  { body, params, headers, ...init }: ApiFetchOptions = {},
): Promise<T> {
  const isFormData =
    typeof FormData !== "undefined" && body instanceof FormData;

  const resolvedHeaders = new Headers(headers);
  if (!isFormData && body !== undefined && !resolvedHeaders.has("Content-Type")) {
    resolvedHeaders.set("Content-Type", "application/json");
  }

  const url = buildUrl(path, params);
  const requestInit: RequestInit = {
    ...init,
    credentials: "include",
    headers: resolvedHeaders,
    body:
      body === undefined
        ? undefined
        : isFormData
          ? body
          : JSON.stringify(body),
  };

  let response = await fetch(url, requestInit);

  if (response.status === 401 && shouldAttemptRefresh(path)) {
    const refreshed = await ensureSessionRefreshed();
    if (refreshed) {
      response = await fetch(url, requestInit);
    }
  }

  const contentType = response.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  const data = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    throw new ApiError(
      response.status,
      extractErrorMessage(data, response.statusText || "Request failed"),
      data,
    );
  }

  return data as T;
}

/**
 * Shared fetch wrapper for binary (Blob) downloads such as PDFs.
 * Reuses the same cookie credentials, 401 refresh retry, and ApiError handling as apiFetch.
 */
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
    const data: unknown = contentType.includes("application/json")
      ? await response.json().catch(() => null)
      : null;
    throw new ApiError(
      response.status,
      extractErrorMessage(data, response.statusText || fallbackError),
      data,
    );
  }

  return response.blob();
}
