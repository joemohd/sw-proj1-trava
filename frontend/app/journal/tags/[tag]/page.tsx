import type { Metadata } from "next";
import { Suspense } from "react";
import "@/styles/journal.css";
import { PostList } from "@/components/journal/PostList";
import { PostListSkeleton } from "@/components/journal/PostListSkeleton";
import {
  buildQueryHref,
  parsePositivePage,
  safeDecodeSegment,
} from "@/components/journal/journal-helpers";
import { PublicShell } from "@/components/layout/PublicShell";
import {
  Breadcrumbs,
  ButtonLink,
  CardLabel,
  Heading,
  MetaText,
  SkeletonLine,
} from "@/components/ui";
import { ApiError } from "@/lib/api";
import { listPostsByTag, type PublicPostsPage } from "@/lib/api/journal";
import { ROUTES } from "@/lib/routes";

interface TagArchivePageProps {
  params: Promise<{ tag: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}

export async function generateMetadata({
  params,
}: Pick<TagArchivePageProps, "params">): Promise<Metadata> {
  const { tag } = await params;
  const decodedTag = safeDecodeSegment(tag);

  return {
    title: `#${decodedTag} — Journal — Trava`,
    description: `Browse published travel stories tagged #${decodedTag} on Trava.`,
  };
}

function TagArchiveSkeleton() {
  return (
    <>
      <section className="journal-page-header">
        <div className="app-container grid max-w-[28rem] gap-3">
          <SkeletonLine variant="short" />
          <SkeletonLine variant="title" />
          <SkeletonLine variant="short" />
        </div>
      </section>
      <section className="journal-section">
        <div className="app-container">
          <PostListSkeleton count={4} label="Loading tagged stories" />
        </div>
      </section>
    </>
  );
}

/**
 * Dynamic SSR tag archive content reading `params` and `searchParams` inside `<Suspense>` (BLG-08).
 */
async function TagArchiveContent({
  params,
  searchParams,
}: TagArchivePageProps) {
  const [{ tag }, resolvedSearch] = await Promise.all([params, searchParams]);
  const decodedTag = safeDecodeSegment(tag);
  const page = parsePositivePage(resolvedSearch.page);
  const basePath = ROUTES.journalTag(decodedTag);
  const retryHref = buildQueryHref(basePath, {
    page: page > 1 ? page : undefined,
  });

  let data: PublicPostsPage | null = null;
  let errorMessage: string | null = null;

  try {
    data = await listPostsByTag(decodedTag, page);
  } catch (err) {
    errorMessage =
      err instanceof ApiError
        ? (err.messages[0] ?? "We could not load stories for this tag.")
        : "We could not load stories for this tag.";
  }

  const totalLabel = data
    ? data.total === 1
      ? "1 published story"
      : `${data.total} published stories`
    : null;

  return (
    <>
      <section
        className="journal-page-header"
        aria-labelledby="tag-archive-heading"
      >
        <div className="app-container">
          <Breadcrumbs
            items={[
              { label: "Journal", href: ROUTES.journal },
              { label: `#${decodedTag}` },
            ]}
            className="mb-4"
          />

          <div className="journal-header-copy">
            <CardLabel>Tag archive</CardLabel>
            <Heading as="h1" id="tag-archive-heading">
              #{decodedTag}
            </Heading>
            {totalLabel && <MetaText tabular>{totalLabel}</MetaText>}
          </div>
        </div>
      </section>

      <section className="journal-section">
        <div className="app-container">
          {errorMessage || !data ? (
            <div className="journal-error-panel" role="alert">
              <h2 className="journal-error-title">Unable to load stories</h2>
              <p className="journal-error-copy">
                {errorMessage ?? "Please try again in a moment."}
              </p>
              <ButtonLink href={retryHref} variant="secondary" size="sm">
                Try again
              </ButtonLink>
            </div>
          ) : (
            <PostList
              data={data}
              basePath={basePath}
              headingLevel="h2"
              emptyTitle={`No stories tagged #${decodedTag}`}
              emptyDescription="There are no published journal posts with this tag yet."
              emptyAction={
                <ButtonLink href={ROUTES.journal} variant="secondary" size="sm">
                  Back to Journal
                </ButtonLink>
              }
              paginationLabel={`Stories tagged ${decodedTag} pagination`}
            />
          )}
        </div>
      </section>
    </>
  );
}

export default function JournalTagPage({
  params,
  searchParams,
}: TagArchivePageProps) {
  return (
    <PublicShell mainLabel="Tagged journal stories">
      <Suspense fallback={<TagArchiveSkeleton />}>
        <TagArchiveContent params={params} searchParams={searchParams} />
      </Suspense>
    </PublicShell>
  );
}
