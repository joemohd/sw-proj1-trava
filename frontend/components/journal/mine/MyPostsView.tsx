"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Button,
  ButtonLink,
  EmptyState,
  Eyebrow,
  Heading,
  Pagination,
  PenLineIcon,
  SkeletonBlock,
  SkeletonLine,
  useToast,
} from "@/components/ui";
import {
  ApiError,
  deletePost,
  listMyPosts,
  type MyPostsPage,
  type MyPostSummary,
} from "@/lib/api";
import { JOURNAL_PAGE_SIZE } from "@/lib/api/journal";
import { ROUTES } from "@/lib/routes";
import { DeletePostDialog } from "./DeletePostDialog";
import { MyPostRow } from "./MyPostRow";
import { expirePostCache } from "../expire-cache";

function parsePageParam(raw: string | null): number {
  if (!raw) return 1;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

function MyPostsSkeleton() {
  return (
    <div
      className="jm-skeleton-list"
      aria-busy="true"
      aria-label="Loading your posts"
    >
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="jm-skeleton-row">
          <div className="jm-skeleton-meta">
            <SkeletonBlock className="jm-skeleton-pill" />
          </div>
          <SkeletonLine variant="title" className="jm-skeleton-title" />
          <SkeletonLine variant="short" className="jm-skeleton-sub" />
        </div>
      ))}
    </div>
  );
}

function MyPostsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const page = parsePageParam(searchParams.get("page"));
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${page}:${reloadKey}`;

  const [fetchState, setFetchState] = useState<{
    key: string | null;
    data: MyPostsPage | null;
    errorMessage: string | null;
  }>({ key: null, data: null, errorMessage: null });

  const loading = fetchState.key !== requestKey;
  const data = fetchState.data;
  const errorMessage = loading ? null : fetchState.errorMessage;

  const [deleteTarget, setDeleteTarget] = useState<MyPostSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const navigateToPage = useCallback(
    (nextPage: number, replace = false) => {
      const target =
        nextPage <= 1 ? ROUTES.myJournal : `${ROUTES.myJournal}?page=${nextPage}`;
      if (replace) {
        router.replace(target);
      } else {
        router.push(target);
      }
    },
    [router],
  );

  // BLG-03, GEN-04, GEN-05: load paginated list of the signed-in author's posts
  useEffect(() => {
    const controller = new AbortController();

    listMyPosts(page, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        // If the requested page is beyond the last available page, step back cleanly
        if (res.items.length === 0 && page > 1) {
          const fallbackPage = Math.max(1, Math.min(page - 1, res.totalPages || 1));
          navigateToPage(fallbackPage, true);
          return;
        }
        setFetchState({ key: requestKey, data: res, errorMessage: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const message =
          err instanceof ApiError
            ? err.messages[0]
            : "We could not load your posts right now.";
        setFetchState({ key: requestKey, data: null, errorMessage: message });
      });

    return () => {
      controller.abort();
    };
  }, [navigateToPage, page, requestKey]);

  // BLG-04, GEN-03, GEN-16: confirm and delete post, then refresh or step back a page
  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await deletePost(deleteTarget.id);
      expirePostCache(deleteTarget.id);
      const removedLastItemOnPage = (data?.items.length ?? 0) <= 1;
      setDeleteTarget(null);
      toast("Post deleted");

      if (removedLastItemOnPage && page > 1) {
        navigateToPage(page - 1, true);
      } else {
        setReloadKey((k) => k + 1);
      }
    } catch (err: unknown) {
      const message =
        err instanceof ApiError
          ? err.messages[0]
          : "Could not delete this post. Please try again.";
      toast(message);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return <MyPostsSkeleton />;
  }

  if (errorMessage) {
    return (
      <div className="je-state-panel" role="alert">
        <EmptyState
          mark="!"
          title="Could not load your posts"
          description={errorMessage}
          action={
            <Button
              variant="secondary"
              onClick={() => setReloadKey((k) => k + 1)}
            >
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  if (!data || data.items.length === 0) {
    return (
      <div className="je-state-panel">
        <EmptyState
          title="You haven't written anything yet"
          description="Draft travel notes privately or publish stories with photographs and an attached itinerary."
          action={
            <ButtonLink href={ROUTES.newJournal}>
              <PenLineIcon size={15} />
              New post
            </ButtonLink>
          }
        />
      </div>
    );
  }

  return (
    <>
      <ul className="jm-list">
        {data.items.map((post) => (
          <MyPostRow
            key={post.id}
            post={post}
            onRequestDelete={(target) => setDeleteTarget(target)}
          />
        ))}
      </ul>

      {data.total > 0 && (
        <Pagination
          className="jm-pagination"
          page={data.page}
          totalItems={data.total}
          pageSize={data.pageSize || JOURNAL_PAGE_SIZE}
          onPageChange={(nextPage) => navigateToPage(nextPage)}
          ariaLabel="My posts pagination"
        />
      )}

      <DeletePostDialog
        open={deleteTarget !== null}
        postTitle={deleteTarget?.title ?? ""}
        deleting={deleting}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </>
  );
}

/**
 * Authenticated view for /journal/mine (ACC-10, BLG-03, BLG-04).
 */
export function MyPostsView() {
  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="My journal posts">
      {() => (
        <div className="app-container je-page">
          <header className="je-header">
            <div className="je-header-copy">
              <Eyebrow>Journal</Eyebrow>
              <Heading as="h1">My posts</Heading>
            </div>
            <div className="je-header-actions">
              <ButtonLink href={ROUTES.newJournal}>
                <PenLineIcon size={15} />
                New post
              </ButtonLink>
            </div>
          </header>

          <Suspense fallback={<MyPostsSkeleton />}>
            <MyPostsContent />
          </Suspense>
        </div>
      )}
    </AuthenticatedShell>
  );
}
