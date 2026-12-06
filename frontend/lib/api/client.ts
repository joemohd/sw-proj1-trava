const SERVER_API_URL = process.env.API_URL ?? "http://localhost:3000";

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
  if (typeof data === "object" && data !== null && "message" in data) {
    const msg = (data as { message: unknown }).message;
    if (Array.isArray(msg)) return msg.join(", ");
    if (typeof msg === "string" && msg.length > 0) return msg;
  }
  return fallback;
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

  const response = await fetch(buildUrl(path, params), {
    ...init,
    credentials: "include",
    headers: resolvedHeaders,
    body:
      body === undefined
        ? undefined
        : isFormData
          ? body
          : JSON.stringify(body),
  });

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
