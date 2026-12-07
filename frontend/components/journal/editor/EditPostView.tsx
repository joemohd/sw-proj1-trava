"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Badge,
  Breadcrumbs,
  Button,
  ButtonLink,
  EmptyState,
  Heading,
  SkeletonBlock,
  SkeletonLine,
  useToast,
  type BadgeTone,
} from "@/components/ui";
import {
  ApiError,
  deletePost,
  getMyPost,
  type PostResponse,
  type PostStatus,
} from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { DeletePostDialog } from "../mine/DeletePostDialog";
import { PostEditorForm } from "./PostEditorForm";
import { expirePostCache } from "../expire-cache";

const STATUS_BADGE: Record<PostStatus, { label: string; tone: BadgeTone }> = {
  published: { label: "Published", tone: "success" },
  draft: { label: "Draft", tone: "warning" },
  archived: { label: "Archived", tone: "error" },
};

type LoadError =
  | { kind: "not-found" }
  | { kind: "forbidden" }
  | { kind: "other"; message: string };

function EditPostSkeleton() {
  return (
    <div
      className="je-editor-skeleton"
      aria-busy="true"
      aria-label="Loading post editor"
    >
      <SkeletonLine variant="short" />
      <SkeletonLine variant="title" />
      <div className="je-editor-grid">
        <div className="je-writing-col">
          <SkeletonLine />
          <SkeletonBlock className="je-skeleton-body" />
        </div>
        <SkeletonBlock className="je-skeleton-side" />
      </div>
    </div>
  );
}

export interface EditPostViewProps {
  postId: string;
}

/**
 * Authenticated view for /journal/[id]/edit (ACC-10, BLG-04, GEN-03).
 */
export function EditPostView({ postId }: EditPostViewProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${postId}:${reloadKey}`;

  const [fetchState, setFetchState] = useState<{
    key: string | null;
    post: PostResponse | null;
    error: LoadError | null;
  }>({ key: null, post: null, error: null });

  const loading = fetchState.key !== requestKey;
  const post = fetchState.post;
  const loadError = loading ? null : fetchState.error;

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // BLG-04: load own post (drafts included) and handle 404/403 gracefully
  useEffect(() => {
    const controller = new AbortController();

    getMyPost(postId, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        setFetchState({ key: requestKey, post: res, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        let nextError: LoadError;
        if (err instanceof ApiError) {
          if (err.status === 404) {
            nextError = { kind: "not-found" };
          } else if (err.status === 403) {
            nextError = { kind: "forbidden" };
          } else {
            nextError = { kind: "other", message: err.messages[0] };
          }
        } else {
          nextError = {
            kind: "other",
            message: "We could not load this post right now.",
          };
        }
        setFetchState({ key: requestKey, post: null, error: nextError });
      });

    return () => {
      controller.abort();
    };
  }, [postId, requestKey]);

  const handlePostChange = (nextPost: PostResponse) => {
    setFetchState((prev) => ({ ...prev, post: nextPost }));
  };

  const handleConfirmDelete = async () => {
    if (!post || deleting) return;
    setDeleting(true);
    try {
      await deletePost(post.id);
      expirePostCache(post.id);
      setDeleteDialogOpen(false);
      toast("Post deleted");
      router.replace(ROUTES.myJournal);
    } catch (err: unknown) {
      const msg =
        err instanceof ApiError
          ? err.messages[0]
          : "Could not delete this post. Please try again.";
      toast(msg);
      setDeleting(false);
    }
  };

  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="Edit journal post">
      {() => (
        <div className="app-container je-page">
          {loading ? (
            <EditPostSkeleton />
          ) : loadError ? (
            <>
              <header className="je-header">
                <div className="je-header-copy">
                  <Breadcrumbs
                    items={[
                      { label: "Journal", href: ROUTES.journal },
                      { label: "My posts", href: ROUTES.myJournal },
                      { label: "Edit post" },
                    ]}
                  />
                  <Heading as="h1">Edit post</Heading>
                </div>
              </header>

              <div className="je-state-panel" role="alert">
                {loadError.kind === "not-found" ? (
                  <EmptyState
                    title="This post doesn't exist"
                    description="It may have been deleted or the link may be incorrect."
                    action={
                      <ButtonLink href={ROUTES.myJournal} variant="secondary">
                        Back to My posts
                      </ButtonLink>
                    }
                  />
                ) : loadError.kind === "forbidden" ? (
                  <EmptyState
                    title="You can only edit your own posts"
                    description="This post belongs to another author and cannot be edited from your account."
                    action={
                      <ButtonLink href={ROUTES.myJournal} variant="secondary">
                        Back to My posts
                      </ButtonLink>
                    }
                  />
                ) : (
                  <EmptyState
                    mark="!"
                    title="Could not load this post"
                    description={loadError.message}
                    action={
                      <Button
                        variant="secondary"
                        onClick={() => setReloadKey((k) => k + 1)}
                      >
                        Try again
                      </Button>
                    }
                  />
                )}
              </div>
            </>
          ) : post ? (
            <>
              <header className="je-header">
                <div className="je-header-copy">
                  <Breadcrumbs
                    items={[
                      { label: "Journal", href: ROUTES.journal },
                      { label: "My posts", href: ROUTES.myJournal },
                      { label: "Edit post" },
                    ]}
                  />
                  <div className="je-header-title-row">
                    <Heading as="h1">Edit post</Heading>
                    <Badge tone={STATUS_BADGE[post.status].tone}>
                      {STATUS_BADGE[post.status].label}
                    </Badge>
                  </div>
                </div>

                {post.status === "published" && (
                  <div className="je-header-actions">
                    <ButtonLink
                      href={ROUTES.journalPost(post.id)}
                      variant="secondary"
                    >
                      View post
                    </ButtonLink>
                  </div>
                )}
              </header>

              <PostEditorForm
                key={post.id}
                mode="edit"
                post={post}
                onPostChange={handlePostChange}
              />

              {/* BLG-04, GEN-03: quiet destructive section separated from editor actions */}
              <section
                className="je-danger-zone"
                aria-labelledby="delete-post-heading"
              >
                <div className="je-danger-copy">
                  <Heading as="h2" scale="h3" id="delete-post-heading">
                    Delete this post
                  </Heading>
                  <p className="je-danger-desc">
                    Removing this post also deletes its likes and comments. This
                    action cannot be undone.
                  </p>
                </div>

                <Button
                  variant="destructive"
                  onClick={() => setDeleteDialogOpen(true)}
                >
                  Delete post
                </Button>
              </section>

              <DeletePostDialog
                open={deleteDialogOpen}
                postTitle={post.title}
                deleting={deleting}
                onOpenChange={setDeleteDialogOpen}
                onConfirm={() => void handleConfirmDelete()}
              />
            </>
          ) : null}
        </div>
      )}
    </AuthenticatedShell>
  );
}
