"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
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
} from "@/components/ui";
import {
  ApiError,
  deletePost,
  getMyPost,
  type PostResponse,
} from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { DeletePostDialog } from "../mine/DeletePostDialog";
import { PostEditorForm } from "./PostEditorForm";
import { expirePostCache } from "../expire-cache";
import { POST_STATUS_BADGE } from "../journal-helpers";

interface NotFoundLoadError {
  kind: "not-found";
}

interface ForbiddenLoadError {
  kind: "forbidden";
}

interface OtherLoadError {
  kind: "other";
  message: string;
}

type LoadError = NotFoundLoadError | ForbiddenLoadError | OtherLoadError;

interface EditPostFetchState {
  key: string | null;
  post: PostResponse | null;
  error: LoadError | null;
}

function EditPostSkeleton() {
  return (
    <div
      className="je-editor-skeleton"
      role="status"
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
  recovery?: "attachments" | "publish";
}

function EditPostContent({ postId, recovery }: EditPostViewProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${postId}:${reloadKey}`;

  const [fetchState, setFetchState] = useState<EditPostFetchState>({
    key: null,
    post: null,
    error: null,
  });

  const loading = fetchState.key !== requestKey;
  const post = fetchState.post;
  let loadError: LoadError | null;
  if (loading) {
    loadError = null;
  } else {
    loadError = fetchState.error;
  }

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    getMyPost(postId, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) {
          return;
        }
        setFetchState({ key: requestKey, post: res, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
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
    if (!post || deleting) {
      return;
    }
    setDeleting(true);
    try {
      await deletePost(post.id);
      expirePostCache(post.id);
      setDeleteDialogOpen(false);
      toast("Post deleted");
      router.replace(ROUTES.myJournal);
    } catch (err: unknown) {
      let msg: string;
      if (err instanceof ApiError) {
        msg = err.messages[0];
      } else {
        msg = "Could not delete this post. Please try again.";
      }
      toast(msg);
      setDeleting(false);
    }
  };

  if (loading) {
    return <EditPostSkeleton />;
  }

  if (loadError) {
    let errorPanelContent: ReactNode;
    if (loadError.kind === "not-found") {
      errorPanelContent = (
        <EmptyState
          title="This post doesn't exist"
          description="It may have been deleted or the link may be incorrect."
          action={
            <ButtonLink href={ROUTES.myJournal} variant="secondary">
              Back to My posts
            </ButtonLink>
          }
        />
      );
    } else if (loadError.kind === "forbidden") {
      errorPanelContent = (
        <EmptyState
          title="You can only edit your own posts"
          description="This post belongs to another author and cannot be edited from your account."
          action={
            <ButtonLink href={ROUTES.myJournal} variant="secondary">
              Back to My posts
            </ButtonLink>
          }
        />
      );
    } else {
      errorPanelContent = (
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
      );
    }

    return (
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
          {errorPanelContent}
        </div>
      </>
    );
  }

  if (!post) {
    return null;
  }

  const statusMeta = POST_STATUS_BADGE[post.status] ?? POST_STATUS_BADGE.draft;

  return (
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
            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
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

      {recovery && post.status === "draft" && (
        <div className="je-state-panel" role="status">
          <p className="m-0">{recovery === "attachments"
            ? "Your draft was saved, but some attachments didn’t upload. Add the missing items before publishing."
            : "Your draft was saved, but we couldn’t publish it. Review the draft and try Publish again."}</p>
        </div>
      )}

      <PostEditorForm
        key={post.id}
        mode="edit"
        post={post}
        onPostChange={handlePostChange}
      />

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
  );
}

/**
 * Authenticated view for /journal/[id]/edit (ACC-10, BLG-04, GEN-03).
 */
export function EditPostView({ postId, recovery }: EditPostViewProps) {
  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="Edit journal post">
      {() => (
        <div className="app-container je-page">
          <EditPostContent postId={postId} recovery={recovery} />
        </div>
      )}
    </AuthenticatedShell>
  );
}
