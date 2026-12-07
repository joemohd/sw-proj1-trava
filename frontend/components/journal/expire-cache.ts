import { expireJournalPostCache } from "@/app/journal/actions";

/**
 * Fire-and-forget: refresh the cached public post/author pages after a
 * successful mutation. A failure only means the page refreshes on its normal
 * cacheLife schedule, so it is never surfaced to the user.
 */
export function expirePostCache(postId: string): void {
  void expireJournalPostCache(postId).catch(() => {});
}
