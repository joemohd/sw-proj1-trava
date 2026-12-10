import "server-only";
import { notFound } from "next/navigation";
import type { FlightBookingItem } from "@/lib/api/flight-bookings";
import { isObjectId } from "@/lib/api/payments";
import { getServerFlightBooking, type ServerFetchResult } from "@/lib/api/server";

/**
 * Dynamic SSR load of the signed-in user's flight booking (milestone-2,
 * ACC-11). Someone else's booking is a backend 404, rendered as not-found.
 * Returns null when the server couldn't authenticate or reach the backend:
 * the client view then loads it after refreshing the session (ACC-10).
 */
export async function loadFlightBooking(id: string): Promise<FlightBookingItem | null> {
  if (!isObjectId(id)) notFound();
  let result: ServerFetchResult<FlightBookingItem> | null = null;
  try {
    result = await getServerFlightBooking(id);
  } catch {
    // Backend unreachable: the client view retries on its own.
  }
  if (result?.kind === "not-found") notFound();
  return result?.kind === "ok" ? result.data : null;
}
