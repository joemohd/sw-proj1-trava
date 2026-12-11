import { expireItineraryCache } from "@/app/itineraries/actions";

export function expirePublicItinerary(itineraryId: string): void {
  void expireItineraryCache(itineraryId).catch(() => {});
}
