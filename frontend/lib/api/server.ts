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

export interface ServerFetchOkResult<T> {
  kind: "ok";
  data: T;
}

export interface ServerFetchUnauthenticatedResult {
  kind: "unauthenticated";
}

export interface ServerFetchNotFoundResult {
  kind: "not-found";
}

export type ServerFetchResult<T> =
  | ServerFetchOkResult<T>
  | ServerFetchUnauthenticatedResult
  | ServerFetchNotFoundResult;

export interface GetServerFlightBookingsParams {
  upcomingPage?: number;
  pastPage?: number;
  cancelledPage?: number;
}

async function serverApiFetch<T>(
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
      if (error.status === 401 || error.status === 403) {
        return { kind: "unauthenticated" };
      }
      if (error.status === 404 || error.status === 400) {
        return { kind: "not-found" };
      }
    }
    throw error;
  }
}

export function getServerHotelBooking(bookingId: string) {
  return toResult(() =>
    serverApiFetch<HotelReservationDetail>(
      `/hotel-bookings/${encodeURIComponent(bookingId)}`,
    ),
  );
}

export function getServerHotelBookingPolicies(bookingId: string) {
  return toResult(() =>
    serverApiFetch<BookingPolicies>(
      `/bookings/hotel/${encodeURIComponent(bookingId)}/policies`,
    ),
  );
}

export function getServerHotelBookings() {
  return toResult(() =>
    serverApiFetch<HotelReservationGroupsResponse>("/hotel-bookings"),
  );
}

export function getServerFlightBookings(params?: GetServerFlightBookingsParams) {
  let queryParams: ApiFetchOptions["params"];
  if (params) {
    queryParams = { ...params };
  }
  return toResult(() =>
    serverApiFetch<FlightBookingListResponse>("/flight-bookings", {
      params: queryParams,
    }),
  );
}

export function getServerFlightBooking(bookingId: string) {
  return toResult(() =>
    serverApiFetch<FlightBookingItem>(
      `/flight-bookings/${encodeURIComponent(bookingId)}`,
    ),
  );
}
