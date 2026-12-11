"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import {
  ApiError,
  getPost,
  type CommentsPage,
  type PostComment,
} from "@/lib/api";
import {
  Button,
  EmptyState,
  Heading,
  MetaText,
  Pagination,
  SkeletonLine,
} from "@/components/ui";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { ROUTES } from "@/lib/routes";
import { CommentForm } from "./CommentForm";
import { CommentItem } from "./CommentItem";
import { ReportDialog } from "./ReportDialog";

export interface CommentsSectionProps {
  postId: string;
  initialComments: CommentsPage;
}

export function CommentsSection({
  postId,
  initialComments,
}: CommentsSectionProps) {
  const user = useCachedAuthUser();

  const sectionRef = useRef<HTMLElement>(null);
  const [commentsPage, setCommentsPage] =
    useState<CommentsPage>(initialComments);
  const [loadingPage, setLoadingPage] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState("");
  const [reportingCommentId, setReportingCommentId] = useState<string | null>(
    null,
  );

  const postPath = ROUTES.journalPost(postId);

  const fetchCommentsPage = useCallback(
    async (targetPage: number) => {
      setLoadingPage(true);
      setLoadError(null);
      setLiveStatus(`Loading page ${targetPage} of comments`);
      try {
        const post = await getPost(postId, targetPage);
        setCommentsPage(post.comments);
        setLiveStatus(
          `Showing page ${post.comments.page} of ${Math.max(1, post.comments.totalPages)}`,
        );
      } catch (err) {
        let message: string;
        if (err instanceof ApiError) {
          message = err.messages[0] ?? "Could not load comments.";
        } else {
          message = "Could not load comments.";
        }
        setLoadError(message);
        setLiveStatus("Failed to load comments");
      } finally {
        setLoadingPage(false);
      }
    },
    [postId],
  );

  const handleCommentAdded = async () => {
    const nextTotal = commentsPage.total + 1;
    const lastPage = Math.max(
      1,
      Math.ceil(nextTotal / Math.max(1, commentsPage.pageSize)),
    );
    await fetchCommentsPage(lastPage);
  };

  const handleCommentUpdated = (updated: PostComment) => {
    setCommentsPage((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id === updated.id) {
          return updated;
        }
        return item;
      }),
    }));
  };

  const handleCommentDeleted = async (deletedId: string) => {
    const remainingOnPage = commentsPage.items.filter(
      (item) => item.id !== deletedId,
    ).length;
    let targetPage: number;
    if (remainingOnPage === 0 && commentsPage.page > 1) {
      targetPage = commentsPage.page - 1;
    } else {
      targetPage = commentsPage.page;
    }
    await fetchCommentsPage(targetPage);
  };

  let countLabel: string;
  if (commentsPage.total === 1) {
    countLabel = "1 comment";
  } else {
    countLabel = `${commentsPage.total} comments`;
  }

  let commentsContent: ReactNode;
  if (loadError) {
    commentsContent = (
      <div className="journal-error-panel" role="alert">
        <h3 className="journal-error-title">Could not load comments</h3>
        <p className="journal-error-copy">{loadError}</p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => fetchCommentsPage(commentsPage.page)}
        >
          Try again
        </Button>
      </div>
    );
  } else if (loadingPage) {
    commentsContent = (
      <div
        className="journal-comment-list"
        role="status"
        aria-busy="true"
        aria-label="Loading comments"
      >
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="journal-comment-item">
            <SkeletonLine variant="short" />
            <SkeletonLine />
            <SkeletonLine variant="short" />
          </div>
        ))}
      </div>
    );
  } else if (commentsPage.items.length === 0) {
    let emptyDescription: string;
    if (!user) {
      emptyDescription = "Sign in above to leave the first comment.";
    } else {
      emptyDescription = "Start the conversation by leaving a note above.";
    }
    commentsContent = (
      <EmptyState
        title="No comments yet"
        description={emptyDescription}
      />
    );
  } else {
    commentsContent = (
      <>
        <ul className="journal-comment-list">
          {commentsPage.items.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              currentUserId={user?.id ?? null}
              postPath={postPath}
              onUpdated={handleCommentUpdated}
              onDeleted={handleCommentDeleted}
              onReport={(commentId) => setReportingCommentId(commentId)}
            />
          ))}
        </ul>

        {commentsPage.total > commentsPage.pageSize && (
          <div className="journal-pagination-wrap">
            <Pagination
              page={commentsPage.page}
              totalItems={commentsPage.total}
              pageSize={commentsPage.pageSize}
              onPageChange={(nextPage) => {
                const reduceMotion = window.matchMedia(
                  "(prefers-reduced-motion: reduce)",
                ).matches;
                let scrollBehavior: ScrollBehavior;
                if (reduceMotion) {
                  scrollBehavior = "auto";
                } else {
                  scrollBehavior = "smooth";
                }
                sectionRef.current?.scrollIntoView({
                  behavior: scrollBehavior,
                  block: "start",
                });
                void fetchCommentsPage(nextPage);
              }}
              ariaLabel="Comments pagination"
            />
          </div>
        )}
      </>
    );
  }

  return (
    <section
      ref={sectionRef}
      id="comments"
      className="journal-comments"
      aria-labelledby="comments-heading"
    >
      <div className="journal-comments-header">
        <Heading as="h2" scale="h3" id="comments-heading">
          Comments
        </Heading>
        <MetaText tabular>{countLabel}</MetaText>
      </div>

      <span className="visually-hidden" role="status" aria-live="polite">
        {liveStatus}
      </span>

      <CommentForm postId={postId} onCommentAdded={handleCommentAdded} />

      {commentsContent}

      {reportingCommentId && (
        <ReportDialog
          open={Boolean(reportingCommentId)}
          onOpenChange={(open) => {
            if (!open) {
              setReportingCommentId(null);
            }
          }}
          targetType="comment"
          targetId={reportingCommentId}
          currentPath={postPath}
        />
      )}
    </section>
  );
}
