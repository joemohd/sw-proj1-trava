import "server-only";
import { notFound } from "next/navigation";
import type { FlightBookingItem } from "@/lib/api/flight-bookings";
import { isObjectId } from "@/lib/api/payments";
import { getServerFlightBooking, type ServerFetchResult } from "@/lib/api/server";

export async function loadFlightBooking(id: string): Promise<FlightBookingItem | null> {
  if (!isObjectId(id)) {
    notFound();
  }
  let result: ServerFetchResult<FlightBookingItem> | null = null;
  try {
    result = await getServerFlightBooking(id);
  } catch {
  }
  if (result?.kind === "not-found") {
    notFound();
  }
  if (result?.kind === "ok") {
    return result.data;
  }
  return null;
}
