"use client";

import Link from "next/link";
import { Badge, Button, ButtonLink, Tag, type BadgeTone } from "@/components/ui";
import type { MyPostSummary, PostStatus } from "@/lib/api";
import { ROUTES } from "@/lib/routes";

const POST_DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function formatPostDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return POST_DATE_FORMAT.format(date);
}

const STATUS_BADGE: Record<PostStatus, { label: string; tone: BadgeTone }> = {
  published: { label: "Published", tone: "success" },
  draft: { label: "Draft", tone: "warning" },
  archived: { label: "Archived", tone: "error" },
};

export interface MyPostRowProps {
  post: MyPostSummary;
  onRequestDelete: (post: MyPostSummary) => void;
}

/**
 * Single row on /journal/mine displaying status, dates, tags, engagement counts,
 * and View/Edit/Delete actions (BLG-03, BLG-04).
 */
export function MyPostRow({ post, onRequestDelete }: MyPostRowProps) {
  const statusMeta = STATUS_BADGE[post.status] ?? STATUS_BADGE.draft;
  const isPublished = post.status === "published";
  const primaryHref = isPublished
    ? ROUTES.journalPost(post.id)
    : ROUTES.journalEdit(post.id);

  const createdLabel = formatPostDate(post.createdAt);
  const updatedLabel = formatPostDate(post.updatedAt);

  return (
    <li className="jm-row">
      <div className="jm-row-main">
        <div className="jm-row-top">
          <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
        </div>

        <h2 className="jm-row-title">
          <Link href={primaryHref} className="jm-row-title-link">
            {post.title}
          </Link>
        </h2>

        <div className="jm-row-meta">
          {createdLabel && <span>Created {createdLabel}</span>}
          {updatedLabel && (
            <>
              <span className="jm-meta-sep" aria-hidden="true">
                ·
              </span>
              <span>Updated {updatedLabel}</span>
            </>
          )}
          <span className="jm-meta-sep" aria-hidden="true">
            ·
          </span>
          <span>
            {post.likeCount} {post.likeCount === 1 ? "like" : "likes"}
          </span>
          <span className="jm-meta-sep" aria-hidden="true">
            ·
          </span>
          <span>
            {post.commentCount}{" "}
            {post.commentCount === 1 ? "comment" : "comments"}
          </span>
        </div>

        {post.tags.length > 0 && (
          <div className="jm-row-tags" aria-label="Post tags">
            {post.tags.map((tag) => (
              <Tag key={tag} variant="muted">
                {tag}
              </Tag>
            ))}
          </div>
        )}
      </div>

      <div className="jm-row-actions">
        {isPublished && (
          <ButtonLink
            href={ROUTES.journalPost(post.id)}
            variant="ghost"
            size="sm"
          >
            View
          </ButtonLink>
        )}
        <ButtonLink
          href={ROUTES.journalEdit(post.id)}
          variant="secondary"
          size="sm"
        >
          Edit
        </ButtonLink>
        <Button
          variant="ghost"
          size="sm"
          className="jm-delete-btn"
          aria-label={`Delete ${post.title}`}
          onClick={() => onRequestDelete(post)}
        >
          Delete
        </Button>
      </div>
    </li>
  );
}
