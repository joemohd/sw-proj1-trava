import type { ReactNode } from "react";
import Link from "next/link";
import { Card } from "@/components/ui";
import type { PublicPostSummary } from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { AuthorByline } from "./AuthorByline";
import { formatEditorialDate } from "./journal-helpers";

export interface PostCardProps {
  post: PublicPostSummary;
  headingLevel?: "h2" | "h3";
}

export function PostCard({ post, headingLevel = "h2" }: PostCardProps) {
  const HeadingTag = headingLevel;
  const formattedDate = formatEditorialDate(post.createdAt);
  let likeLabel: string;
  if (post.likeCount === 1) {
    likeLabel = "like";
  } else {
    likeLabel = "likes";
  }
  let commentLabel: string;
  if (post.commentCount === 1) {
    commentLabel = "comment";
  } else {
    commentLabel = "comments";
  }

  let tagsContent: ReactNode;
  if (post.tags.length > 0) {
    tagsContent = (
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
    );
  } else {
    tagsContent = <span />;
  }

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
        {tagsContent}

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
