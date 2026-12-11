"use client";

import Link from "next/link";
import { Badge, Button, ButtonLink, Tag } from "@/components/ui";
import type { MyPostSummary } from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import {
  formatCompactDateUtc,
  hasMeaningfulUpdate,
  POST_STATUS_BADGE,
} from "../journal-helpers";

export interface MyPostRowProps {
  post: MyPostSummary;
  onRequestDelete: (post: MyPostSummary) => void;
}

export function MyPostRow({ post, onRequestDelete }: MyPostRowProps) {
  const statusMeta = POST_STATUS_BADGE[post.status] ?? POST_STATUS_BADGE.draft;
  const isPublished = post.status === "published";
  let primaryHref: string;
  if (isPublished) {
    primaryHref = ROUTES.journalPost(post.id);
  } else {
    primaryHref = ROUTES.journalEdit(post.id);
  }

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

  const createdLabel = formatCompactDateUtc(post.createdAt);
  let updatedLabel = "";
  if (hasMeaningfulUpdate(post.createdAt, post.updatedAt)) {
    updatedLabel = formatCompactDateUtc(post.updatedAt);
  }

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
              <span className="meta-sep" aria-hidden="true">
                ·
              </span>
              <span>Updated {updatedLabel}</span>
            </>
          )}
          <span className="meta-sep" aria-hidden="true">
            ·
          </span>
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

        {post.tags.length > 0 && (
          <div className="jm-row-tags" role="group" aria-label="Post tags">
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
