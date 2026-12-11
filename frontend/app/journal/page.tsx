import type { Metadata } from "next";
import { Suspense } from "react";
import "@/styles/journal.css";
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

interface JournalPageProps {
  searchParams: Promise<{
    q?: string | string[];
    tag?: string | string[];
    page?: string | string[];
  }>;
}

/**
 * Dynamic SSR results section reading `searchParams` inside `<Suspense>` (BLG-02, BLG-08, BLG-09).
 */
async function JournalResults({
  searchParams,
}: Pick<JournalPageProps, "searchParams">) {
  const resolved = await searchParams;
  const q = readQueryString(resolved.q, SEARCH_MAX_LENGTH);
  const tag = readQueryString(resolved.tag);
  const page = parsePositivePage(resolved.page);

  const retryHref = buildQueryHref(ROUTES.journal, {
    q: q || undefined,
    tag: tag || undefined,
    page: page > 1 ? page : undefined,
  });

  let data: PublicPostsPage | null = null;
  let errorMessage: string | null = null;

  try {
    data = await listPosts({
      q: q || undefined,
      tag: tag || undefined,
      page,
    });
  } catch (err) {
    errorMessage =
      err instanceof ApiError
        ? (err.messages[0] ?? "We could not load journal stories right now.")
        : "We could not load journal stories right now.";
  }

  const hasFilters = Boolean(q || tag);

  return (
    <>
      <JournalSearchForm initialQuery={q} activeTag={tag} />

      {errorMessage || !data ? (
        <SearchError
          title="Unable to load stories"
          description={errorMessage ?? "Please try again in a moment."}
          action={<ButtonLink href={retryHref} variant="secondary">Try again</ButtonLink>}
        />
      ) : (
        <PostList
          data={data}
          basePath={ROUTES.journal}
          preservedParams={{
            q: q || undefined,
            tag: tag || undefined,
          }}
          headingLevel="h3"
          resultsHeading="Journal stories"
          emptyTitle={hasFilters ? "No matching stories" : "No stories yet"}
          emptyDescription={
            hasFilters
              ? "Try a different keyword or clear your active filters to browse all published posts."
              : "Published travel stories from the Trava community will appear here."
          }
          emptyAction={
            hasFilters ? (
              <ButtonLink href={ROUTES.journal} variant="secondary" size="sm">
                Clear filters
              </ButtonLink>
            ) : undefined
          }
          paginationLabel="Journal listing pagination"
        />
      )}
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
