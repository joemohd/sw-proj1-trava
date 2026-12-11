import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { listAllAirports, type AirportItem } from "@/lib/api";

const FLIGHT_CACHE_TAGS = {
  airports: "flight-airports",
};

/** Cached list of all airports for flight search forms and filters. */
export async function getCachedAirports(): Promise<AirportItem[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(FLIGHT_CACHE_TAGS.airports);
  return await listAllAirports();
}
