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

interface JournalPostRouteParams {
  id: string;
}

interface JournalPostPageProps {
  params: Promise<JournalPostRouteParams>;
}

async function getCachedPost(postId: string): Promise<PublicPostDetail | null> {
  "use cache";
  cacheLife("minutes");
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
  let updatedDate: string | null = null;
  if (hasMeaningfulUpdate(post.createdAt, post.updatedAt)) {
    updatedDate = formatEditorialDate(post.updatedAt);
  }
  const readingTime = estimateReadingTime(post.body);
  const postPath = ROUTES.journalPost(post.id);

  return (
    <>
      <div className="journal-reading-progress" aria-hidden="true" />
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

          <PostGallery images={post.images} postTitle={post.title} />

          <div className="journal-article-body">
            {renderPlainTextBody(post.body)}
          </div>

          {post.itinerary && <ItineraryCallout itinerary={post.itinerary} />}
        </article>

        <div
          className="journal-engagement-bar"
          role="group"
          aria-label="Story actions"
        >
          <LikeButton
            postId={post.id}
            initialLikeCount={post.likeCount}
            initialLiked={Boolean(post.liked)}
          />
          <div className="journal-engagement-actions">
            <ShareLinkButton path={postPath} title={post.title} />
            <ReportPostButton
              postId={post.id}
              authorId={post.author.id}
              currentPath={postPath}
            />
          </div>
        </div>

        <CommentsSection postId={post.id} initialComments={post.comments} />
      </div>
    </div>
    </>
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
