"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Dialog, LinkButton, Textarea, useToast } from "@/components/ui";
import {
  ApiError,
  deleteReview,
  submitHotelReview,
  updateReview,
  type MyHotelReview,
} from "@/lib/api";
import { formatShortDateUtc } from "@/lib/format";
import { StarRatingInput } from "./StarRatingInput";

export const REVIEW_COMMENT_MAX = 1000;

export interface ReservationReviewProps {
  bookingId: string;
  review: MyHotelReview | null;
  onChange: (review: MyHotelReview | null) => void;
}

function errorText(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.status < 500 ? err.messages.join(" ") || fallback : fallback;
}

/**
 * Review for a completed stay (HTL-23): write one (1–5 stars, optional
 * comment up to 1000 characters), edit it, or delete it after confirming
 * (GEN-03). Shows the hotel's reply when there is one (HTL-26).
 */
export function ReservationReview({ bookingId, review, onChange }: ReservationReviewProps) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  /** Selector to focus after the next render (GEN-16). */
  const focusNext = useRef<string | null>(null);

  // Switching between the form and the saved review removes the control that had
  // focus, so each switch names where focus goes next.
  useEffect(() => {
    if (!focusNext.current) return;
    sectionRef.current?.querySelector<HTMLElement>(focusNext.current)?.focus();
    focusNext.current = null;
  }, [editing, review]);

  const handleDelete = async () => {
    if (!review) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteReview(review.id);
      setDeleting(false);
      setConfirmDelete(false);
      focusNext.current = "#review-heading";
      onChange(null);
      toast("Your review was deleted.");
    } catch (err) {
      setDeleting(false);
      setDeleteError(errorText(err, "We couldn't delete your review. Please try again."));
    }
  };

  return (
    <section ref={sectionRef} className="hotel-detail-card" aria-labelledby="review-heading">
      <h2 id="review-heading" tabIndex={-1} className="hotel-section-title">
        Your review
      </h2>

      {!review || editing ? (
        <ReviewForm
          bookingId={bookingId}
          existing={editing ? review : null}
          onSaved={(saved) => {
            focusNext.current = "#review-heading";
            onChange(saved);
            setEditing(false);
            toast(editing ? "Your review was updated." : "Thanks for reviewing your stay.");
          }}
          onCancel={
            editing
              ? () => {
                  focusNext.current = "button[data-edit-review]";
                  setEditing(false);
                }
              : undefined
          }
        />
      ) : (
        <div className="hotel-my-review">
          <p className="hotel-review-rating" aria-label={`You rated ${review.rating} out of 5`}>
            <span aria-hidden="true">{"★".repeat(review.rating)}</span>
            <span aria-hidden="true" className="hotel-stars-empty">
              {"★".repeat(5 - review.rating)}
            </span>
          </p>
          {review.comment ? (
            <p className="hotel-review-comment">{review.comment}</p>
          ) : (
            <p className="hotel-filters-note">No written comment.</p>
          )}
          {review.reply && (
            <div className="hotel-review-reply">
              <p className="hotel-review-reply-label">
                Response from the hotel · {formatShortDateUtc(review.reply.repliedAt)}
              </p>
              <p className="hotel-review-reply-text">{review.reply.text}</p>
            </div>
          )}
          <div className="hotel-my-review-actions">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-edit-review
              onClick={() => {
                focusNext.current = ".hotel-star-option input:checked";
                setEditing(true);
              }}
            >
              Edit review
            </Button>
            <LinkButton tone="quiet" onClick={() => setConfirmDelete(true)}>
              Delete review
            </LinkButton>
          </div>
        </div>
      )}

      <Dialog
        open={confirmDelete}
        onOpenChange={(open) => {
          setConfirmDelete(open);
          if (!open) setDeleteError(null);
        }}
        label="Delete review"
        title="Delete your review?"
        lightDismiss={!deleting}
        footer={
          <>
            <Button type="button" variant="secondary" size="sm" disabled={deleting} onClick={() => setConfirmDelete(false)}>
              Keep review
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              status={deleting ? "pending" : "idle"}
              pendingLabel="Deleting…"
              onClick={handleDelete}
            >
              Delete review
            </Button>
          </>
        }
      >
        <div className="hotel-dialog-form">
          <p className="hotel-dialog-copy">
            Your rating and comment will be removed from the hotel&apos;s page
            {review?.reply ? ", along with the hotel's reply" : ""}. You can write a new review afterwards.
          </p>
          {deleteError && (
            <p className="hotel-banner hotel-banner-error" role="alert">
              {deleteError}
            </p>
          )}
        </div>
      </Dialog>
    </section>
  );
}

interface ReviewFormProps {
  bookingId: string;
  existing: MyHotelReview | null;
  onSaved: (review: MyHotelReview) => void;
  onCancel?: () => void;
}

function ReviewForm({ bookingId, existing, onSaved, onCancel }: ReviewFormProps) {
  const [rating, setRating] = useState<number | null>(existing?.rating ?? null);
  const [comment, setComment] = useState(existing?.comment ?? "");
  const [ratingError, setRatingError] = useState<string>();
  const [commentError, setCommentError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const trimmed = comment.trim();
    const nextRatingError = rating === null ? "Choose a rating from 1 to 5 stars." : undefined;
    const nextCommentError =
      trimmed.length > REVIEW_COMMENT_MAX ? `Keep your comment to ${REVIEW_COMMENT_MAX} characters.` : undefined;
    setRatingError(nextRatingError);
    setCommentError(nextCommentError);
    if (nextRatingError || nextCommentError || rating === null) return;

    setSaving(true);
    setFormError(null);
    try {
      const saved = existing
        ? await updateReview(existing.id, { rating, comment: trimmed })
        : await submitHotelReview(bookingId, { rating, ...(trimmed ? { comment: trimmed } : {}) });
      setSaving(false);
      onSaved(saved);
    } catch (err) {
      setSaving(false);
      setFormError(errorText(err, "We couldn't save your review. Please try again."));
    }
  };

  return (
    <form className="hotel-review-form" onSubmit={handleSubmit} noValidate aria-label={existing ? "Edit review" : "Write a review"}>
      <StarRatingInput
        value={rating}
        onChange={(value) => {
          setRating(value);
          setRatingError(undefined);
        }}
        error={ratingError}
        disabled={saving}
      />
      <Textarea
        label="Comment (optional)"
        hint="What stood out about your stay?"
        rows={5}
        maxLength={REVIEW_COMMENT_MAX}
        showCounter
        value={comment}
        onChange={(event) => {
          setComment(event.target.value);
          setCommentError(undefined);
        }}
        error={commentError}
        disabled={saving}
      />
      {formError && (
        <p className="hotel-banner hotel-banner-error" role="alert">
          {formError}
        </p>
      )}
      <div className="hotel-my-review-actions">
        <Button
          type="submit"
          variant="primary"
          size="sm"
          status={saving ? "pending" : "idle"}
          pendingLabel="Saving…"
        >
          {existing ? "Save changes" : "Post review"}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
