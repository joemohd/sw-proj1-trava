import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment, Suspense } from "react";
import "@/styles/journal.css";
import { AuthorByline } from "@/components/journal/AuthorByline";
import { CommentsSection } from "@/components/journal/CommentsSection";
import { ItineraryCallout } from "@/components/journal/ItineraryCallout";
import { LikeButton } from "@/components/journal/LikeButton";
import { PostAuthorControls } from "@/components/journal/PostAuthorControls";
import { PostGallery } from "@/components/journal/PostGallery";
import { ReportPostButton } from "@/components/journal/ReportDialog";
import { ShareLinkButton } from "@/components/journal/ShareLinkButton";
import {
  buildMetaDescription,
  estimateReadingTime,
  formatEditorialDate,
  hasMeaningfulUpdate,
  JOURNAL_CACHE_TAGS,
} from "@/components/journal/journal-helpers";
import { PublicShell } from "@/components/layout/PublicShell";
import {
  Breadcrumbs,
  Heading,
  SkeletonBlock,
  SkeletonLine,
} from "@/components/ui";
import { ApiError, getPost, type PublicPostDetail } from "@/lib/api";
import { ROUTES } from "@/lib/routes";

interface JournalPostPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Cached public post loader (ISR / static rendering via Next.js 16 `'use cache'`).
 * Returns `null` on 404 so callers invoke `notFound()`; rethrows unexpected errors.
 */
async function getCachedPost(postId: string): Promise<PublicPostDetail | null> {
  "use cache";
  cacheLife("minutes"); // short: likes/comments change often; mutations also call updateTag
  cacheTag(JOURNAL_CACHE_TAGS.postAll, JOURNAL_CACHE_TAGS.post(postId));

  try {
    return await getPost(postId);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function generateMetadata({
  params,
}: JournalPostPageProps): Promise<Metadata> {
  const { id } = await params;
  const post = await getCachedPost(id);

  if (!post) {
    return {
      title: "Story not found — Journal — Trava",
    };
  }

  return {
    title: `${post.title} — Journal — Trava`,
    description: buildMetaDescription(post.body, 160),
  };
}

/**
 * Splits plain-text article body on blank lines into paragraphs while preserving
 * single line breaks as `<br />` without HTML injection (BLG-02).
 */
function renderPlainTextBody(body: string) {
  const paragraphs = body
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);

  return paragraphs.map((paragraph, pIndex) => {
    const lines = paragraph.split(/\r?\n/);
    return (
      <p key={pIndex} className="journal-article-paragraph">
        {lines.map((line, lIndex) => (
          <Fragment key={lIndex}>
            {lIndex > 0 && <br />}
            {line}
          </Fragment>
        ))}
      </p>
    );
  });
}

function PostDetailSkeleton() {
  return (
    <div
      className="app-container journal-article-shell"
      role="status"
      aria-busy="true"
      aria-label="Loading journal story"
    >
      <div className="journal-article-container grid gap-6">
        <SkeletonLine variant="short" />
        <SkeletonLine variant="title" />
        <SkeletonLine variant="short" />
        <SkeletonBlock className="journal-skeleton-hero" />
        <div className="grid gap-3">
          <SkeletonLine />
          <SkeletonLine />
          <SkeletonLine variant="short" />
        </div>
      </div>
    </div>
  );
}

async function PostDetailContent({ params }: JournalPostPageProps) {
  const { id } = await params;
  const post = await getCachedPost(id);

  if (!post) {
    notFound();
  }

  const publishedDate = formatEditorialDate(post.createdAt);
  const updatedDate = hasMeaningfulUpdate(post.createdAt, post.updatedAt)
    ? formatEditorialDate(post.updatedAt)
    : null;
  const readingTime = estimateReadingTime(post.body);
  const postPath = ROUTES.journalPost(post.id);

  return (
    <div className="app-container journal-article-shell">
      <div className="journal-article-container">
        <Breadcrumbs
          items={[
            { label: "Journal", href: ROUTES.journal },
            { label: post.title },
          ]}
          className="mb-6"
        />

        <article>
          <header className="journal-article-header">
            <Heading as="h1">{post.title}</Heading>

            <div className="journal-article-byline-row">
              <div className="journal-post-meta">
                <AuthorByline author={post.author} />

                {publishedDate && (
                  <>
                    <span className="meta-sep" aria-hidden="true">
                      ·
                    </span>
                    <time dateTime={post.createdAt} className="tabular-val">
                      {publishedDate}
                    </time>
                  </>
                )}

                {updatedDate && (
                  <>
                    <span className="meta-sep" aria-hidden="true">
                      ·
                    </span>
                    <span className="tabular-val">Updated {updatedDate}</span>
                  </>
                )}

                <span className="meta-sep" aria-hidden="true">
                  ·
                </span>
                <span className="tabular-val">{readingTime}</span>
              </div>

              <PostAuthorControls postId={post.id} authorId={post.author.id} />
            </div>

            {post.tags.length > 0 && (
              <ul className="journal-tag-list" aria-label="Story tags">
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
            )}
          </header>

          {/* BLG-10: responsive photo gallery (up to 5 images) */}
          <PostGallery images={post.images} postTitle={post.title} />

          {/* BLG-02: full plain-text story body */}
          <div className="journal-article-body">
            {renderPlainTextBody(post.body)}
          </div>

          {/* BLG-13: attached public itinerary callout */}
          {post.itinerary && <ItineraryCallout itinerary={post.itinerary} />}
        </article>

        {/* BLG-06, GEN-09: interactive like and report controls */}
        <div
          className="journal-engagement-bar"
          role="group"
          aria-label="Story actions"
        >
          <LikeButton postId={post.id} initialLikeCount={post.likeCount} />
          <div className="journal-engagement-actions">
            <ShareLinkButton path={postPath} />
            <ReportPostButton postId={post.id} currentPath={postPath} />
          </div>
        </div>

        {/* BLG-05, BLG-07, GEN-03, GEN-05, GEN-09: interactive comments */}
        <CommentsSection postId={post.id} initialComments={post.comments} />
      </div>
    </div>
  );
}

export default function JournalPostPage({ params }: JournalPostPageProps) {
  return (
    <PublicShell mainLabel="Journal story">
      <Suspense fallback={<PostDetailSkeleton />}>
        <PostDetailContent params={params} />
      </Suspense>
    </PublicShell>
  );
}
