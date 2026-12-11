"use server";

import { updateTag } from "next/cache";
import { ITINERARY_CACHE_TAGS } from "@/components/itineraries/itinerary-helpers";
import { JOURNAL_CACHE_TAGS } from "@/components/journal/journal-helpers";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

export async function expireItineraryCache(itineraryId: string): Promise<void> {
  if (!OBJECT_ID.test(itineraryId)) {
    return;
  }
  updateTag(ITINERARY_CACHE_TAGS.public(itineraryId));
  updateTag(JOURNAL_CACHE_TAGS.authorAll);
}
