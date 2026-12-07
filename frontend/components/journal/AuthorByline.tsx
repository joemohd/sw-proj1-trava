import Link from "next/link";
import type { AuthorSummary } from "@/lib/api";
import { ROUTES } from "@/lib/routes";

export interface AuthorBylineProps {
  author: AuthorSummary;
}

/**
 * Renders an author link for active accounts or plain text for deactivated
 * accounts (`id: null`, ACC-12).
 */
export function AuthorByline({ author }: AuthorBylineProps) {
  if (author.id) {
    return (
      <Link href={ROUTES.author(author.id)} className="journal-author-link">
        {author.name}
      </Link>
    );
  }

  return (
    <span className="journal-author-deleted">
      {author.name || "Deleted user"}
    </span>
  );
}
