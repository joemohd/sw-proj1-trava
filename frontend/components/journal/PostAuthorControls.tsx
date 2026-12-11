"use client";

import { ButtonLink } from "@/components/ui";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { ROUTES } from "@/lib/routes";

export interface PostAuthorControlsProps {
  postId: string;
  authorId: string | null;
}

export function PostAuthorControls({
  postId,
  authorId,
}: PostAuthorControlsProps) {
  const user = useCachedAuthUser();

  if (!authorId || user?.id !== authorId) {
    return null;
  }

  return (
    <ButtonLink href={ROUTES.journalEdit(postId)} variant="secondary" size="sm">
      Edit post
    </ButtonLink>
  );
}
