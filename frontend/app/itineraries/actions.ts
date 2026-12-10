"use server";

import { updateTag } from "next/cache";
import { ITINERARY_CACHE_TAGS } from "@/components/itineraries/itinerary-helpers";
import { JOURNAL_CACHE_TAGS } from "@/components/journal/journal-helpers";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/**
 * Expires the cached public itinerary page after its owner changes, publishes,
 * unpublishes or deletes it (ITN-01, ITN-05, ITN-10, ITN-14, ITN-20, ITN-21).
 * Author pages list public itineraries (BLG-12), so they are expired too.
 * It only drops Next.js cache entries: the backend still authorizes every
 * mutation (GEN-13), so this action grants nothing by itself.
 */
export async function expireItineraryCache(itineraryId: string): Promise<void> {
  if (!OBJECT_ID.test(itineraryId)) return;
  updateTag(ITINERARY_CACHE_TAGS.public(itineraryId));
  updateTag(JOURNAL_CACHE_TAGS.authorAll);
}
