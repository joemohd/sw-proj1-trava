"use server";

import { updateTag } from "next/cache";
import { JOURNAL_CACHE_TAGS } from "@/components/journal/journal-helpers";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

export async function expireJournalPostCache(postId: string): Promise<void> {
  if (!OBJECT_ID.test(postId)) {
    return;
  }
  updateTag(JOURNAL_CACHE_TAGS.post(postId));
  updateTag(JOURNAL_CACHE_TAGS.postAll);
  updateTag(JOURNAL_CACHE_TAGS.authorAll);
}
