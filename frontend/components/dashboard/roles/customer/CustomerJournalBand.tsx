"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  Badge,
  BookOpenIcon,
  ButtonLink,
  MetaText,
  PenLineIcon,
} from "@/components/ui";
import { POST_STATUS_BADGE } from "@/components/journal/journal-helpers";
import type { MyPostSummary } from "@/lib/api";
import { formatShortDate } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { DashboardCard } from "../../DashboardCard";

interface CustomerJournalBandProps {
  loading: boolean;
  error?: boolean;
  onRetry?: () => void;
  myPosts: MyPostSummary[];
}

export function CustomerJournalBand({
  loading,
  error,
  onRetry,
  myPosts,
}: CustomerJournalBandProps) {
  const latestPost = myPosts[0] ?? null;

  let footer: ReactNode;
  let content: ReactNode;
  if (latestPost) {
    let postHref = ROUTES.journalEdit(latestPost.id);
    let postActionLabel = "Continue draft";
    if (latestPost.status === "published") {
      postHref = ROUTES.journalPost(latestPost.id);
      postActionLabel = "Open post";
    }

    footer = (
      <>
        <Link href={postHref} className="dash-card-link">
          <PenLineIcon size={14} />
          {postActionLabel}
        </Link>
        <Link href={ROUTES.journal} className="dash-card-link-quiet">
          Active posts
        </Link>
      </>
    );

    const statusMeta =
      POST_STATUS_BADGE[latestPost.status] ?? POST_STATUS_BADGE.draft;

    let likeLabel = "likes";
    if (latestPost.likeCount === 1) {
      likeLabel = "like";
    }

    let commentLabel = "comments";
    if (latestPost.commentCount === 1) {
      commentLabel = "comment";
    }

    content = (
      <>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
          {myPosts.length > 1 && (
            <MetaText tabular>+{myPosts.length - 1} more</MetaText>
          )}
        </div>

        <h2 className="dash-card-title">
          <Link href={postHref} className="dash-card-title-link">
            {latestPost.title}
          </Link>
        </h2>

        <MetaText tabular>
          Updated {formatShortDate(latestPost.updatedAt)} ·{" "}
          {latestPost.likeCount} {likeLabel} · {latestPost.commentCount}{" "}
          {commentLabel}
        </MetaText>
      </>
    );
  } else {
    footer = (
      <>
        <ButtonLink href={ROUTES.newJournal} variant="secondary" size="sm">
          <PenLineIcon size={14} />
          Write a post
        </ButtonLink>
        <Link href={ROUTES.journal} className="dash-card-link-quiet">
          Read journal
        </Link>
      </>
    );

    content = (
      <>
        <h2 className="dash-card-title">No posts yet</h2>
        <p className="dash-card-copy">
          Draft travel notes privately or publish stories with an attached
          itinerary.
        </p>
      </>
    );
  }

  return (
    <DashboardCard
      kicker="Journal"
      icon={<BookOpenIcon size={15} />}
      headerLink={{ href: ROUTES.myJournal, label: "My posts" }}
      surface="linen"
      loading={loading}
      error={error}
      onRetry={onRetry}
      footer={footer}
    >
      {content}
    </DashboardCard>
  );
}
