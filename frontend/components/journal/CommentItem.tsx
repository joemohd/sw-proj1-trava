"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ApiError } from "@/lib/api";
import {
  COMMENT_MAX_LENGTH,
  deleteComment,
  updateComment,
  type PostComment,
} from "@/lib/api/journal";
import {
  Button,
  Dialog,
  LinkButton,
  Textarea,
  useToast,
} from "@/components/ui";
import { loginWithNext, ROUTES } from "@/lib/routes";
import { formatEditorialDate } from "./journal-helpers";
import { expirePostCache } from "./expire-cache";

export interface CommentItemProps {
  comment: PostComment;
  currentUserId: string | null;
  postPath: string;
  onUpdated: (updated: PostComment) => void;
  onDeleted: (commentId: string) => Promise<void> | void;
  onReport: (commentId: string) => void;
}

function isCommentEdited(createdAt: string, updatedAt: string): boolean {
  const created = Date.parse(createdAt);
  const updated = Date.parse(updatedAt);
  if (Number.isNaN(created) || Number.isNaN(updated)) return false;
  return updated - created > 1000;
}

/**
 * Single comment row with inline editing, delete confirmation dialog,
 * and report action (BLG-05, BLG-07, GEN-03, GEN-09, ACC-12).
 */
export function CommentItem({
  comment,
  currentUserId,
  postPath,
  onUpdated,
  onDeleted,
  onReport,
}: CommentItemProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(comment.text);
  const [editError, setEditError] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const isOwn = Boolean(currentUserId && comment.author.id === currentUserId);
  const canReport = Boolean(currentUserId && !isOwn);
  const formattedDate = formatEditorialDate(comment.createdAt);
  const edited = isCommentEdited(comment.createdAt, comment.updatedAt);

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
    if (saving) return;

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
    if (deleting) return;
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

  return (
    <li className="journal-comment-item">
      <div className="journal-comment-head">
        <div className="journal-comment-meta">
          {/* ACC-12: deactivated authors render as plain text */}
          {comment.author.id ? (
            <Link
              href={ROUTES.author(comment.author.id)}
              className="journal-author-link"
            >
              {comment.author.name}
            </Link>
          ) : (
            <span className="journal-author-deleted">Deleted user</span>
          )}

          {formattedDate && (
            <>
              <span className="journal-meta-sep" aria-hidden="true">
                /
              </span>
              <time dateTime={comment.createdAt} className="tabular-val">
                {formattedDate}
              </time>
            </>
          )}

          {edited && (
            <>
              <span className="journal-meta-sep" aria-hidden="true">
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
              <LinkButton tone="quiet" onClick={() => onReport(comment.id)}>
                Report
              </LinkButton>
            )}
          </div>
        )}
      </div>

      {editing ? (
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
              if (editError) setEditError(undefined);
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
              status={saving ? "pending" : "idle"}
              pendingLabel="Saving…"
            >
              Save changes
            </Button>
          </div>
        </form>
      ) : (
        <p className="journal-comment-text">{comment.text}</p>
      )}

      {/* GEN-03: confirmation dialog for destructive comment deletion */}
      <Dialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        label="Confirm deletion"
        title="Delete comment"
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
              status={deleting ? "pending" : "idle"}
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
