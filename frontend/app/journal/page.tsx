import type { Metadata } from "next";
import { Suspense } from "react";
import "@/styles/journal.css";
import { JournalQuickLinks } from "@/components/journal/JournalQuickLinks";
import { JournalSearchForm } from "@/components/journal/JournalSearchForm";
import { PostList } from "@/components/journal/PostList";
import { PostListSkeleton } from "@/components/journal/PostListSkeleton";
import {
  buildQueryHref,
  parsePositivePage,
  readQueryString,
} from "@/components/journal/journal-helpers";
import { PublicShell } from "@/components/layout/PublicShell";
import { ButtonLink, CardLabel, Heading, Prose } from "@/components/ui";
import { ApiError } from "@/lib/api";
import {
  listPosts,
  SEARCH_MAX_LENGTH,
  type PublicPostsPage,
} from "@/lib/api/journal";
import { ROUTES } from "@/lib/routes";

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
          basePath={ROUTES.journal}
          preservedParams={{
            q: q || undefined,
            tag: tag || undefined,
          }}
          headingLevel="h2"
          emptyTitle={hasFilters ? "No matching stories" : "No stories yet"}
          emptyDescription={
            hasFilters
              ? "Try a different keyword or clear your active filters to browse all published posts."
              : "Published travel stories from the Trava community will appear here."
          }
          emptyAction={
            hasFilters ? (
              <ButtonLink href={ROUTES.journal} variant="secondary" size="sm">
                Reset filters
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
      <section className="journal-page-header" aria-labelledby="journal-heading">
        <div className="app-container">
          <div className="journal-header-row">
            <div className="journal-header-copy">
              <CardLabel>Journal</CardLabel>
              <Heading as="h1" id="journal-heading">
                Stories from the road
              </Heading>
              <Prose variant="lead" className="m-0">
                Field notes, slow itineraries, and dispatches written by Trava
                travellers.
              </Prose>
            </div>

            <JournalQuickLinks />
          </div>
        </div>
      </section>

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
