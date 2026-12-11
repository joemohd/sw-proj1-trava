import { expireJournalPostCache } from "@/app/journal/actions";

export function expirePostCache(postId: string): void {
  void expireJournalPostCache(postId).catch(() => {});
}
