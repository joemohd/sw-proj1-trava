import { expireItineraryCache } from "@/app/itineraries/actions";

/**
 * Fire-and-forget: refresh the cached public itinerary page after a successful
 * owner mutation. A failure only means the page refreshes on its normal
 * cacheLife schedule, so it is never surfaced to the user.
 */
export function expirePublicItinerary(itineraryId: string): void {
  void expireItineraryCache(itineraryId).catch(() => {});
}
