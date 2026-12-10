/**
 * Server-only API helpers for dynamic SSR of signed-in pages (ACC-11, milestone-2).
 *
 * The backend authenticates only via the HttpOnly `access_token` cookie
 * (backend/src/auth/guards/jwt-auth.guard.ts). `apiFetch` cannot refresh or
 * forward cookies on the server, so these helpers forward the incoming
 * request's access token explicitly.
 *
 * Do NOT re-export from `lib/api/index.ts`: that barrel is imported by client
 * components, and `next/headers` only works in server code. Call these inside
 * a <Suspense> boundary (cacheComponents treats cookies() as runtime data).
 */
// Next.js resolves `server-only` internally (no npm install needed): importing
// this module from a Client Component fails the build.
import "server-only";
import { cookies } from "next/headers";
import type {
  FlightBookingItem,
  FlightBookingListResponse,
  HotelReservationDetail,
  HotelReservationGroupsResponse,
} from "./bookings";
import { ApiError, apiFetch, type ApiFetchOptions } from "./client";
import type { BookingPolicies } from "./payments";

const ACCESS_TOKEN_COOKIE = "access_token";

/**
 * Outcome of an authenticated server fetch. `unauthenticated` covers a missing
 * or expired token: the page should hand off to its client view, which can
 * refresh the session and redirect to login (ACC-10).
 */
export type ServerFetchResult<T> =
  | { kind: "ok"; data: T }
  | { kind: "unauthenticated" }
  | { kind: "not-found" };

/** apiFetch with the caller's access token forwarded and caching disabled. */
export async function serverApiFetch<T>(
  path: string,
  { headers, ...options }: ApiFetchOptions = {},
): Promise<T> {
  const token = (await cookies()).get(ACCESS_TOKEN_COOKIE)?.value;
  const forwarded = new Headers(headers);
  if (token) {
    forwarded.set("cookie", `${ACCESS_TOKEN_COOKIE}=${token}`);
  }
  return apiFetch<T>(path, { cache: "no-store", ...options, headers: forwarded });
}

async function toResult<T>(request: () => Promise<T>): Promise<ServerFetchResult<T>> {
  try {
    return { kind: "ok", data: await request() };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401 || error.status === 403) return { kind: "unauthenticated" };
      if (error.status === 404 || error.status === 400) return { kind: "not-found" };
    }
    throw error;
  }
}

/** GET /api/hotel-bookings/:id for the signed-in user (HTL-20). */
export function getServerHotelBooking(bookingId: string) {
  return toResult(() =>
    serverApiFetch<HotelReservationDetail>(
      `/hotel-bookings/${encodeURIComponent(bookingId)}`,
    ),
  );
}

/** GET /api/bookings/hotel/:id/policies for the signed-in user (PAY-02). */
export function getServerHotelBookingPolicies(bookingId: string) {
  return toResult(() =>
    serverApiFetch<BookingPolicies>(
      `/bookings/hotel/${encodeURIComponent(bookingId)}/policies`,
    ),
  );
}

/** GET /api/hotel-bookings for the signed-in user (HTL-20). */
export function getServerHotelBookings() {
  return toResult(() =>
    serverApiFetch<HotelReservationGroupsResponse>("/hotel-bookings"),
  );
}

/** GET /api/flight-bookings for the signed-in user (FLT-25). */
export function getServerFlightBookings(params?: {
  upcomingPage?: number;
  pastPage?: number;
  cancelledPage?: number;
}) {
  return toResult(() =>
    serverApiFetch<FlightBookingListResponse>("/flight-bookings", {
      params: params ? { ...params } : undefined,
    }),
  );
}

/** GET /api/flight-bookings/:id for the signed-in user (FLT-25). */
export function getServerFlightBooking(bookingId: string) {
  return toResult(() =>
    serverApiFetch<FlightBookingItem>(
      `/flight-bookings/${encodeURIComponent(bookingId)}`,
    ),
  );
}
