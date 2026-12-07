"use server";

import { updateTag } from "next/cache";
import { JOURNAL_CACHE_TAGS } from "@/components/journal/journal-helpers";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/**
 * Expires the cached public post page and author pages after an author or
 * commenter changes a post (BLG-02, BLG-04, BLG-05, BLG-07, BLG-10, BLG-12, BLG-13).
 * It only drops Next.js cache entries — the backend still authorizes every
 * mutation (GEN-13), so this action grants nothing by itself.
 */
export async function expireJournalPostCache(postId: string): Promise<void> {
  if (!OBJECT_ID.test(postId)) return;
  updateTag(JOURNAL_CACHE_TAGS.post(postId));
  updateTag(JOURNAL_CACHE_TAGS.authorAll);
}
