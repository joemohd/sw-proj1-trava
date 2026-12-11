import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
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

interface AuthorProfilePageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    postsPage?: string | string[];
    itinerariesPage?: string | string[];
  }>;
}

/**
 * Cached public author profile loader (ISR / static rendering via `'use cache'`).
 * Returns `null` on 404 (nonexistent or deactivated author per ACC-12); rethrows others.
 */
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

/**
 * Public author profile content (BLG-12, ITN-20, GEN-04, GEN-05, ACC-12).
 */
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

  const authorBasePath = ROUTES.author(author.id);
  const joinedLabel = formatJoinedMonthYear(author.joinedAt);
  const postsCountLabel =
    author.posts.total === 1 ? "1 story" : `${author.posts.total} stories`;
  const itinerariesCountLabel =
    author.itineraries.total === 1
      ? "1 itinerary"
      : `${author.itineraries.total} itineraries`;

  return (
    <>
      <section
        className="journal-page-header journal-page-header-linen"
        aria-labelledby="author-heading"
      >
        <div className="app-container">
          <Breadcrumbs
            items={[
              { label: "Journal", href: ROUTES.journal },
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
        {/* Section 1: Published posts (BLG-12) */}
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
              itinerariesPage:
                itinerariesPage > 1 ? itinerariesPage : undefined,
            }}
            headingLevel="h3"
            emptyTitle="No published posts yet"
            emptyDescription={`${author.name} has not published any travel stories yet.`}
            paginationLabel="Author published posts pagination"
          />
        </section>

        {/* Section 2: Public itineraries (ITN-20) */}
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

          {author.itineraries.items.length === 0 ? (
            <EmptyState
              title="No public itineraries yet"
              description={`${author.name} has not shared any public itineraries yet.`}
            />
          ) : (
            <div>
              <ul className="author-itinerary-list">
                {author.itineraries.items.map((itinerary) => {
                  const startDateLabel = formatCompactDateUtc(
                    itinerary.startDate,
                  );
                  const daysLabel =
                    itinerary.dayCount === 1
                      ? "1 day"
                      : `${itinerary.dayCount} days`;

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
                    postsPage: postsPage > 1 ? postsPage : undefined,
                  }}
                  page={author.itineraries.page}
                  totalItems={author.itineraries.total}
                  pageSize={author.itineraries.pageSize}
                  ariaLabel="Author public itineraries pagination"
                />
              )}
            </div>
          )}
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
