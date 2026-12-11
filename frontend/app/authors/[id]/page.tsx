import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import "@/styles/journal.css";
import { PostList } from "@/components/journal/PostList";
import { PostListSkeleton } from "@/components/journal/PostListSkeleton";
import { UrlPagination } from "@/components/journal/UrlPagination";
import {
  formatCompactDateUtc,
  formatJoinedMonthYear,
  JOURNAL_CACHE_TAGS,
} from "@/components/journal/journal-helpers";
import { PublicShell } from "@/components/layout/PublicShell";
import {
  Breadcrumbs,
  EmptyState,
  Eyebrow,
  Heading,
  MetaText,
  SkeletonLine,
} from "@/components/ui";
import { ApiError, getAuthor, type AuthorPage } from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { parsePositivePage } from "@/lib/query";

interface AuthorRouteParams {
  id: string;
}

interface AuthorProfileSearchParams {
  from?: string | string[];
  postsPage?: string | string[];
  itinerariesPage?: string | string[];
}

interface AuthorProfilePageProps {
  params: Promise<AuthorRouteParams>;
  searchParams: Promise<AuthorProfileSearchParams>;
}

async function getCachedAuthor(
  authorId: string,
  postsPage: number,
  itinerariesPage: number,
): Promise<AuthorPage | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(JOURNAL_CACHE_TAGS.authorAll, JOURNAL_CACHE_TAGS.author(authorId));

  try {
    return await getAuthor(authorId, { postsPage, itinerariesPage });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function generateMetadata({
  params,
}: Pick<AuthorProfilePageProps, "params">): Promise<Metadata> {
  const { id } = await params;
  const author = await getCachedAuthor(id, 1, 1);

  if (!author) {
    return {
      title: "Author not found — Trava",
    };
  }

  return {
    title: `${author.name} (@${author.username}) — Trava`,
    description: `Read published travel stories and public itineraries by ${author.name} on Trava.`,
  };
}

function AuthorProfileSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading author profile">
      <section className="journal-page-header journal-page-header-linen">
        <div className="app-container grid measure-narrow gap-3">
          <SkeletonLine variant="short" />
          <SkeletonLine variant="title" />
          <SkeletonLine variant="short" />
        </div>
      </section>
      <section className="journal-section">
        <div className="app-container">
          <PostListSkeleton count={3} label="Loading author posts" />
        </div>
      </section>
    </div>
  );
}

async function AuthorProfileContent({
  params,
  searchParams,
}: AuthorProfilePageProps) {
  const [{ id }, resolvedSearch] = await Promise.all([params, searchParams]);
  const postsPage = parsePositivePage(resolvedSearch.postsPage);
  const itinerariesPage = parsePositivePage(resolvedSearch.itinerariesPage);

  const author = await getCachedAuthor(id, postsPage, itinerariesPage);

  if (!author) {
    notFound();
  }

  let parentLabel = "Home";
  let parentHref: string = ROUTES.home;
  let from: "itineraries" | "journal" | undefined;
  if (resolvedSearch.from === "itineraries") {
    parentLabel = "Itineraries";
    parentHref = ROUTES.itineraries;
    from = "itineraries";
  } else if (resolvedSearch.from === "journal") {
    parentLabel = "Journal";
    parentHref = ROUTES.journal;
    from = "journal";
  }
  const authorBasePath = ROUTES.author(author.id);
  const joinedLabel = formatJoinedMonthYear(author.joinedAt);
  let postsCountLabel = `${author.posts.total} stories`;
  if (author.posts.total === 1) {
    postsCountLabel = "1 story";
  }
  let itinerariesCountLabel = `${author.itineraries.total} itineraries`;
  if (author.itineraries.total === 1) {
    itinerariesCountLabel = "1 itinerary";
  }

  let preservedItinerariesPage: number | undefined;
  if (itinerariesPage > 1) {
    preservedItinerariesPage = itinerariesPage;
  }

  let preservedPostsPage: number | undefined;
  if (postsPage > 1) {
    preservedPostsPage = postsPage;
  }

  let itinerariesContent: ReactNode;
  if (author.itineraries.items.length === 0) {
    itinerariesContent = (
      <EmptyState
        title="No public itineraries yet"
        description={`${author.name} has not shared any public itineraries yet.`}
      />
    );
  } else {
    itinerariesContent = (
      <div>
        <ul className="author-itinerary-list">
          {author.itineraries.items.map((itinerary) => {
            const startDateLabel = formatCompactDateUtc(
              itinerary.startDate,
            );
            let daysLabel = `${itinerary.dayCount} days`;
            if (itinerary.dayCount === 1) {
              daysLabel = "1 day";
            }

            return (
              <li
                key={itinerary.id}
                className="author-itinerary-item"
              >
                <Link
                  href={ROUTES.itinerary(itinerary.id)}
                  className="author-itinerary-link"
                >
                  <span className="author-itinerary-title">
                    {itinerary.title}
                  </span>
                  <span className="author-itinerary-meta">
                    {startDateLabel && (
                      <>
                        <time dateTime={itinerary.startDate}>
                          {startDateLabel}
                        </time>
                        <span className="meta-sep" aria-hidden="true">
                          ·
                        </span>
                      </>
                    )}
                    <span>{daysLabel}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        {author.itineraries.total > author.itineraries.pageSize && (
          <UrlPagination
            basePath={authorBasePath}
            pageParam="itinerariesPage"
            preservedParams={{
              from,
              postsPage: preservedPostsPage,
            }}
            page={author.itineraries.page}
            totalItems={author.itineraries.total}
            pageSize={author.itineraries.pageSize}
            ariaLabel="Author public itineraries pagination"
          />
        )}
      </div>
    );
  }

  return (
    <>
      <section
        className="journal-page-header journal-page-header-linen"
        aria-labelledby="author-heading"
      >
        <div className="app-container">
          <Breadcrumbs
            items={[
              { label: parentLabel, href: parentHref },
              { label: author.name },
            ]}
            className="mb-4"
          />

          <div className="journal-header-copy">
            <Eyebrow>Author</Eyebrow>
            <Heading as="h1" id="author-heading">
              {author.name}
            </Heading>
            <div className="author-header-meta">
              <span className="author-username">@{author.username}</span>
              {joinedLabel && (
                <>
                  <span className="meta-sep" aria-hidden="true">
                    ·
                  </span>
                  <span className="tabular-val">Joined {joinedLabel}</span>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="app-container journal-section author-sections">
        <section aria-labelledby="author-posts-heading">
          <div className="author-section-head">
            <Heading as="h2" scale="h2" id="author-posts-heading">
              Published posts
            </Heading>
            <MetaText tabular>{postsCountLabel}</MetaText>
          </div>

          <PostList
            data={author.posts}
            basePath={authorBasePath}
            pageParam="postsPage"
            preservedParams={{
              from,
              itinerariesPage: preservedItinerariesPage,
            }}
            headingLevel="h3"
            emptyTitle="No published posts yet"
            emptyDescription={`${author.name} has not published any travel stories yet.`}
            paginationLabel="Author published posts pagination"
          />
        </section>

        <section
          className="journal-section-bordered pt-8"
          aria-labelledby="author-itineraries-heading"
        >
          <div className="author-section-head">
            <Heading as="h2" scale="h2" id="author-itineraries-heading">
              Public itineraries
            </Heading>
            <MetaText tabular>{itinerariesCountLabel}</MetaText>
          </div>

          {itinerariesContent}
        </section>
      </div>
    </>
  );
}

export default function AuthorProfilePage({
  params,
  searchParams,
}: AuthorProfilePageProps) {
  return (
    <PublicShell mainLabel="Author profile">
      <Suspense fallback={<AuthorProfileSkeleton />}>
        <AuthorProfileContent params={params} searchParams={searchParams} />
      </Suspense>
    </PublicShell>
  );
}
