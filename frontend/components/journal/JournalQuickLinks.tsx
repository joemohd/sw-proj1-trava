"use client";

import { ButtonLink } from "@/components/ui";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { ROUTES } from "@/lib/routes";

/**
 * Auth-aware quick actions shown on `/journal` only for signed-in Registered Users.
 */
export function JournalQuickLinks() {
  const user = useCachedAuthUser();

  if (user?.role !== "user") {
    return null;
  }

  return (
    <div className="journal-quick-links">
      <ButtonLink href={ROUTES.myJournal} variant="secondary" size="sm">
        My posts
      </ButtonLink>
      <ButtonLink href={ROUTES.newJournal} variant="primary" size="sm">
        Write a post
      </ButtonLink>
    </div>
  );
}
