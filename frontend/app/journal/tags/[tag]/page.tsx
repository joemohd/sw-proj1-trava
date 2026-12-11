import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { Suspense, type ReactNode } from "react";
import "@/styles/journal.css";
import { PostList } from "@/components/journal/PostList";
import { PostListSkeleton } from "@/components/journal/PostListSkeleton";
import { JOURNAL_CACHE_TAGS, safeDecodeSegment } from "@/components/journal/journal-helpers";
import { SearchError } from "@/components/search/SearchPresentation";
import { PublicShell } from "@/components/layout/PublicShell";
import {
  Breadcrumbs,
  ButtonLink,
  Eyebrow,
  Heading,
  MetaText,
  SkeletonLine,
} from "@/components/ui";
import { ApiError, listPostsByTag, type PublicPostsPage } from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { buildQueryHref, parsePositivePage } from "@/lib/query";

interface TagArchiveRouteParams {
  tag: string;
}

interface TagArchiveSearchParams {
  page?: string | string[];
}

interface TagArchivePageProps {
  params: Promise<TagArchiveRouteParams>;
  searchParams: Promise<TagArchiveSearchParams>;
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
        <div className="app-container grid measure-narrow gap-3">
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

async function getCachedTagPosts(decodedTag: string, page: number): Promise<PublicPostsPage> {
  "use cache";
  cacheLife("minutes");
  cacheTag(JOURNAL_CACHE_TAGS.postAll);
  return listPostsByTag(decodedTag, page);
}

async function TagArchiveContent({
  params,
  searchParams,
}: TagArchivePageProps) {
  const [{ tag }, resolvedSearch] = await Promise.all([params, searchParams]);
  const decodedTag = safeDecodeSegment(tag);
  const page = parsePositivePage(resolvedSearch.page);
  const basePath = ROUTES.journalTag(decodedTag);
  let queryPage: number | undefined;
  if (page > 1) {
    queryPage = page;
  }

  const retryHref = buildQueryHref(basePath, {
    page: queryPage,
  });

  let data: PublicPostsPage | null = null;
  let errorMessage: string | null = null;

  try {
    data = await getCachedTagPosts(decodedTag, page);
  } catch (err) {
    if (err instanceof ApiError) {
      errorMessage = err.messages[0] ?? "We could not load stories for this tag.";
    } else {
      errorMessage = "We could not load stories for this tag.";
    }
  }

  let totalLabel: string | null = null;
  if (data) {
    if (data.total === 1) {
      totalLabel = "1 published story";
    } else {
      totalLabel = `${data.total} published stories`;
    }
  }

  let archiveContent: ReactNode;
  if (errorMessage || !data) {
    archiveContent = (
      <SearchError
        title="Unable to load stories"
        description={errorMessage ?? "Please try again in a moment."}
        action={<ButtonLink href={retryHref} variant="secondary">Try again</ButtonLink>}
      />
    );
  } else {
    archiveContent = (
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
    );
  }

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
            <Eyebrow>Tag archive</Eyebrow>
            <Heading as="h1" id="tag-archive-heading">
              #{decodedTag}
            </Heading>
            {totalLabel && <MetaText tabular>{totalLabel}</MetaText>}
          </div>
        </div>
      </section>

      <section className="journal-section">
        <div className="app-container">
          {archiveContent}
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
