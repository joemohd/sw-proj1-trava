"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { addComment, ApiError, COMMENT_MAX_LENGTH } from "@/lib/api";
import { Button, ButtonLink, Textarea, useToast } from "@/components/ui";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { loginWithNext, ROUTES } from "@/lib/routes";
import { expirePostCache } from "./expire-cache";

const DRAFT_KEY_PREFIX = "trava:comment-draft:";

const draftListeners = new Set<() => void>();

function emitDraftChange(): void {
  for (const listener of draftListeners) {
    listener();
  }
}

function subscribeCommentDraft(listener: () => void): () => void {
  draftListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      draftListeners.delete(listener);
    };
  }
  const handleStorage = () => {
    listener();
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    draftListeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function readCommentDraft(storageKey: string): string {
  if (typeof window === "undefined") {
    return "";
  }
  try {
    return window.localStorage.getItem(storageKey) ?? "";
  } catch {
    return "";
  }
}

function writeCommentDraft(storageKey: string, value: string): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    if (value.trim().length > 0) {
      window.localStorage.setItem(storageKey, value);
    } else {
      window.localStorage.removeItem(storageKey);
    }
  } catch {
    // Ignore storage quota or private-mode access errors
  }
  emitDraftChange();
}

interface LocalCommentDraft {
  postId: string;
  value: string;
}

export interface CommentFormProps {
  postId: string;
  onCommentAdded: () => Promise<void> | void;
}

export function CommentForm({ postId, onCommentAdded }: CommentFormProps) {
  const router = useRouter();
  const user = useCachedAuthUser();
  const { toast } = useToast();

  const storageKey = `${DRAFT_KEY_PREFIX}${postId}`;
  const storedDraft = useSyncExternalStore(
    subscribeCommentDraft,
    () => readCommentDraft(storageKey),
    () => "",
  );
  const [localDraft, setLocalDraft] = useState<LocalCommentDraft | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  let text = storedDraft;
  if (localDraft && localDraft.postId === postId) {
    text = localDraft.value;
  }

  const postPath = ROUTES.journalPost(postId);

  if (!user) {
    return (
      <div className="journal-comment-guest">
        <p className="m-0 text-sm text-text-secondary">
          Sign in to leave a comment on this story.
        </p>
        <ButtonLink
          href={loginWithNext(postPath)}
          variant="secondary"
          size="sm"
        >
          Sign in to comment
        </ButtonLink>
      </div>
    );
  }

  if (user.role !== "user") {
    return (
      <div className="journal-comment-guest">
        <p className="m-0 text-sm text-text-secondary">
          Commenting is available for traveler accounts.
        </p>
      </div>
    );
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) {
      return;
    }

    const trimmed = text.trim();
    if (!trimmed) {
      setError("Please write a comment before posting.");
      return;
    }
    if (trimmed.length > COMMENT_MAX_LENGTH) {
      setError(`Comment must be ${COMMENT_MAX_LENGTH} characters or fewer.`);
      return;
    }

    setError(undefined);
    setSubmitting(true);
    try {
      await addComment(postId, trimmed);
      expirePostCache(postId);
      setLocalDraft(null);
      writeCommentDraft(storageKey, "");
      toast("Comment posted");
      await onCommentAdded();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          router.push(loginWithNext(postPath));
          return;
        }
        setError(
          err.messages.join(" ") || "Could not post comment. Please try again.",
        );
      } else {
        setError("Could not post comment. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  let submitStatus: "pending" | "idle";
  if (submitting) {
    submitStatus = "pending";
  } else {
    submitStatus = "idle";
  }

  const isSubmitDisabled = !text.trim() || submitting;

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="journal-comment-form"
      aria-label="Add a comment"
    >
      <Textarea
        label="Add a comment"
        placeholder="Share a note or question for the author"
        rows={3}
        maxLength={COMMENT_MAX_LENGTH}
        showCounter
        required
        value={text}
        onChange={(e) => {
          const nextValue = e.target.value;
          setLocalDraft({ postId, value: nextValue });
          writeCommentDraft(storageKey, nextValue);
          if (error) {
            setError(undefined);
          }
        }}
        error={error}
        disabled={submitting}
      />

      <div className="journal-comment-form-actions">
        <Button
          type="submit"
          variant="primary"
          size="sm"
          disabled={isSubmitDisabled}
          status={submitStatus}
          pendingLabel="Posting…"
        >
          Post comment
        </Button>
      </div>
    </form>
  );
}
