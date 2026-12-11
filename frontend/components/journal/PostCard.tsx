import Link from "next/link";
import { Card } from "@/components/ui";
import type { PublicPostSummary } from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { AuthorByline } from "./AuthorByline";
import { formatEditorialDate } from "./journal-helpers";

export interface PostCardProps {
  post: PublicPostSummary;
  /** Semantic heading element for the card title (keeps h1->h2->h3 hierarchy valid). */
  headingLevel?: "h2" | "h3";
}

/**
 * Editorial post summary row used on `/journal`, `/journal/tags/[tag]`, and `/authors/[id]`.
 * Implements BLG-02, BLG-08, BLG-12, and ACC-12 (deactivated authors render as plain text).
 */
export function PostCard({ post, headingLevel = "h2" }: PostCardProps) {
  const HeadingTag = headingLevel;
  const formattedDate = formatEditorialDate(post.createdAt);
  const likeLabel = post.likeCount === 1 ? "like" : "likes";
  const commentLabel = post.commentCount === 1 ? "comment" : "comments";

  return (
    <Card className="search-result-card journal-post-card">
      <div className="journal-post-meta">
        <AuthorByline author={post.author} />

        {formattedDate && (
          <>
            <span className="meta-sep" aria-hidden="true">
              ·
            </span>
            <time dateTime={post.createdAt} className="tabular-val">
              {formattedDate}
            </time>
          </>
        )}
      </div>

      <HeadingTag className="journal-post-title">
        <Link
          href={ROUTES.journalPost(post.id)}
          className="journal-post-title-link"
          prefetch={true}
        >
          {post.title}
        </Link>
      </HeadingTag>

      {post.excerpt && (
        <p className="journal-post-excerpt">{post.excerpt}</p>
      )}

      <div className="journal-post-footer">
        {post.tags.length > 0 ? (
          <ul className="journal-tag-list" aria-label="Post tags">
            {post.tags.map((tag) => (
              <li key={tag}>
                <Link
                  href={ROUTES.journalTag(tag)}
                  className="journal-tag-link"
                >
                  #{tag}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <span />
        )}

        <div className="journal-post-stats" role="group" aria-label="Post engagement">
          <span>
            {post.likeCount} {likeLabel}
          </span>
          <span className="meta-sep" aria-hidden="true">
            ·
          </span>
          <span>
            {post.commentCount} {commentLabel}
          </span>
        </div>
      </div>
    </Card>
  );
}
