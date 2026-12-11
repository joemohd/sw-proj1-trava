"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import {
  ApiError,
  COMMENT_MAX_LENGTH,
  deleteComment,
  updateComment,
  type PostComment,
} from "@/lib/api";
import {
  Button,
  Dialog,
  LinkButton,
  Textarea,
  useToast,
} from "@/components/ui";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { loginWithNext } from "@/lib/routes";
import { AuthorByline } from "./AuthorByline";
import { formatEditorialDate, hasMeaningfulUpdate } from "./journal-helpers";
import { expirePostCache } from "./expire-cache";

export interface CommentItemProps {
  comment: PostComment;
  currentUserId: string | null;
  postPath: string;
  onUpdated: (updated: PostComment) => void;
  onDeleted: (commentId: string) => Promise<void> | void;
  onReport: (commentId: string) => void;
}

export function CommentItem({
  comment,
  currentUserId,
  postPath,
  onUpdated,
  onDeleted,
  onReport,
}: CommentItemProps) {
  const router = useRouter();
  const currentUser = useCachedAuthUser();
  const { toast } = useToast();

  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(comment.text);
  const [editError, setEditError] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const resolvedUserId = currentUser?.id ?? currentUserId;
  const isOwn = Boolean(resolvedUserId && comment.author.id === resolvedUserId);
  let canReport = false;
  if (!currentUser && !currentUserId) {
    canReport = true;
  } else if (currentUser?.role === "user" && !isOwn) {
    canReport = true;
  }

  const handleReportClick = () => {
    if (!currentUser) {
      router.push(loginWithNext(postPath));
      return;
    }
    onReport(comment.id);
  };
  const formattedDate = formatEditorialDate(comment.createdAt);
  const edited = hasMeaningfulUpdate(
    comment.createdAt,
    comment.updatedAt,
    1_000,
  );

  const handleStartEdit = () => {
    setDraftText(comment.text);
    setEditError(undefined);
    setEditing(true);
  };

  const handleCancelEdit = () => {
    setEditing(false);
    setDraftText(comment.text);
    setEditError(undefined);
  };

  const handleSaveEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) {
      return;
    }

    const trimmed = draftText.trim();
    if (!trimmed) {
      setEditError("Comment cannot be empty.");
      return;
    }
    if (trimmed.length > COMMENT_MAX_LENGTH) {
      setEditError(`Comment must be ${COMMENT_MAX_LENGTH} characters or fewer.`);
      return;
    }

    setEditError(undefined);
    setSaving(true);
    try {
      const updated = await updateComment(comment.id, trimmed);
      expirePostCache(comment.postId);
      onUpdated(updated);
      setEditing(false);
      toast("Comment updated");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          router.push(loginWithNext(postPath));
          return;
        }
        setEditError(
          err.messages.join(" ") ||
            "Could not update comment. Please try again.",
        );
      } else {
        setEditError("Could not update comment. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (deleting) {
      return;
    }
    setDeleting(true);
    try {
      await deleteComment(comment.id);
      expirePostCache(comment.postId);
      setConfirmDeleteOpen(false);
      toast("Comment deleted");
      await onDeleted(comment.id);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setConfirmDeleteOpen(false);
          router.push(loginWithNext(postPath));
          return;
        }
        toast(err.messages[0] ?? "Could not delete comment. Please try again.");
      } else {
        toast("Could not delete comment. Please try again.");
      }
    } finally {
      setDeleting(false);
    }
  };

  let saveStatus: "pending" | "idle";
  if (saving) {
    saveStatus = "pending";
  } else {
    saveStatus = "idle";
  }

  let deleteStatus: "pending" | "idle";
  if (deleting) {
    deleteStatus = "pending";
  } else {
    deleteStatus = "idle";
  }

  let bodyContent: ReactNode;
  if (editing) {
    bodyContent = (
      <form
        onSubmit={handleSaveEdit}
        noValidate
        className="journal-comment-edit-form"
        aria-label="Edit comment"
      >
        <Textarea
          label="Edit comment"
          rows={3}
          maxLength={COMMENT_MAX_LENGTH}
          showCounter
          required
          value={draftText}
          onChange={(e) => {
            setDraftText(e.target.value);
            if (editError) {
              setEditError(undefined);
            }
          }}
          error={editError}
          disabled={saving}
        />
        <div className="journal-comment-form-actions">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={saving}
            onClick={handleCancelEdit}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={saving}
            status={saveStatus}
            pendingLabel="Saving…"
          >
            Save changes
          </Button>
        </div>
      </form>
    );
  } else {
    bodyContent = <p className="journal-comment-text">{comment.text}</p>;
  }

  return (
    <li className="journal-comment-item">
      <div className="journal-comment-head">
        <div className="journal-comment-meta">
          <AuthorByline author={comment.author} />

          {formattedDate && (
            <>
              <span className="meta-sep" aria-hidden="true">
                /
              </span>
              <time dateTime={comment.createdAt} className="tabular-val">
                {formattedDate}
              </time>
            </>
          )}

          {edited && (
            <>
              <span className="meta-sep" aria-hidden="true">
                ·
              </span>
              <span>edited</span>
            </>
          )}
        </div>

        {!editing && (isOwn || canReport) && (
          <div className="journal-comment-actions">
            {isOwn && (
              <>
                <LinkButton tone="quiet" onClick={handleStartEdit}>
                  Edit
                </LinkButton>
                <LinkButton
                  tone="quiet"
                  onClick={() => setConfirmDeleteOpen(true)}
                >
                  Delete
                </LinkButton>
              </>
            )}

            {canReport && (
              <LinkButton tone="quiet" onClick={handleReportClick}>
                Report
              </LinkButton>
            )}
          </div>
        )}
      </div>

      {bodyContent}

      <Dialog
        open={confirmDeleteOpen}
        onOpenChange={(nextOpen) => {
          if (deleting && !nextOpen) {
            return;
          }
          setConfirmDeleteOpen(nextOpen);
        }}
        label="Confirm deletion"
        title="Delete comment"
        lightDismiss={!deleting}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={deleting}
              onClick={() => setConfirmDeleteOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={deleting}
              status={deleteStatus}
              pendingLabel="Deleting…"
              onClick={handleConfirmDelete}
            >
              Delete comment
            </Button>
          </>
        }
      >
        <p className="journal-dialog-copy">
          Are you sure you want to delete this comment? This action cannot be
          undone.
        </p>
      </Dialog>
    </li>
  );
}
