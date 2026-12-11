import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { Suspense, type ReactNode } from "react";
import "@/styles/journal.css";
import { JOURNAL_CACHE_TAGS } from "@/components/journal/journal-helpers";
import { JournalQuickLinks } from "@/components/journal/JournalQuickLinks";
import { JournalSearchForm } from "@/components/journal/JournalSearchForm";
import { PostList } from "@/components/journal/PostList";
import { PostListSkeleton } from "@/components/journal/PostListSkeleton";
import { SearchError, TripSearchHeader } from "@/components/search/SearchPresentation";
import { PublicShell } from "@/components/layout/PublicShell";
import { ButtonLink } from "@/components/ui";
import {
  ApiError,
  listPosts,
  SEARCH_MAX_LENGTH,
  type PublicPostsPage,
} from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { buildQueryHref, parsePositivePage, readQueryString } from "@/lib/query";

export const metadata: Metadata = {
  title: "Journal — Trava",
  description:
    "Read travel stories, field notes, and trip journals shared by the Trava community.",
};

interface JournalSearchParams {
  q?: string | string[];
  tag?: string | string[];
  page?: string | string[];
}

interface JournalPageProps {
  searchParams: Promise<JournalSearchParams>;
}

async function getCachedJournalPosts(tag: string | undefined, page: number): Promise<PublicPostsPage> {
  "use cache";
  cacheLife("minutes");
  cacheTag(JOURNAL_CACHE_TAGS.postAll);
  return listPosts({ tag, page });
}

async function JournalResults({
  searchParams,
}: Pick<JournalPageProps, "searchParams">) {
  const resolved = await searchParams;
  const q = readQueryString(resolved.q, SEARCH_MAX_LENGTH);
  const tag = readQueryString(resolved.tag);
  const page = parsePositivePage(resolved.page);

  let queryPage: number | undefined;
  if (page > 1) {
    queryPage = page;
  }

  const retryHref = buildQueryHref(ROUTES.journal, {
    q: q || undefined,
    tag: tag || undefined,
    page: queryPage,
  });

  let data: PublicPostsPage | null = null;
  let errorMessage: string | null = null;

  try {
    if (q) {
      data = await listPosts({
        q,
        tag: tag || undefined,
        page,
      });
    } else {
      data = await getCachedJournalPosts(tag || undefined, page);
    }
  } catch (err) {
    if (err instanceof ApiError) {
      errorMessage = err.messages[0] ?? "We could not load journal stories right now.";
    } else {
      errorMessage = "We could not load journal stories right now.";
    }
  }

  const hasFilters = Boolean(q || tag);

  let resultsNode: ReactNode;
  if (errorMessage || !data) {
    resultsNode = (
      <SearchError
        title="Unable to load stories"
        description={errorMessage ?? "Please try again in a moment."}
        action={<ButtonLink href={retryHref} variant="secondary">Try again</ButtonLink>}
      />
    );
  } else {
    let emptyTitle: string;
    let emptyDescription: string;
    let emptyAction: ReactNode;
    if (hasFilters) {
      emptyTitle = "No matching stories";
      emptyDescription =
        "Try a different keyword or clear your active filters to browse all published posts.";
      emptyAction = (
        <ButtonLink href={ROUTES.journal} variant="secondary" size="sm">
          Clear filters
        </ButtonLink>
      );
    } else {
      emptyTitle = "No stories yet";
      emptyDescription =
        "Published travel stories from the Trava community will appear here.";
    }

    resultsNode = (
      <PostList
        data={data}
        basePath={ROUTES.journal}
        preservedParams={{
          q: q || undefined,
          tag: tag || undefined,
        }}
        headingLevel="h3"
        resultsHeading="Journal stories"
        emptyTitle={emptyTitle}
        emptyDescription={emptyDescription}
        emptyAction={emptyAction}
        paginationLabel="Journal listing pagination"
      />
    );
  }

  return (
    <>
      <JournalSearchForm initialQuery={q} activeTag={tag} />

      {resultsNode}
    </>
  );
}

export default function JournalPage({ searchParams }: JournalPageProps) {
  return (
    <PublicShell mainLabel="Travel journal">
      <TripSearchHeader
        eyebrow="Journal"
        headingId="journal-heading"
        title="Stories from the road"
        description="Field notes, slow itineraries, and dispatches written by Trava travellers."
        action={<JournalQuickLinks />}
        bordered
      />

      <section className="journal-section">
        <div className="app-container">
          <Suspense fallback={<PostListSkeleton count={5} />}>
            <JournalResults searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </PublicShell>
  );
}
