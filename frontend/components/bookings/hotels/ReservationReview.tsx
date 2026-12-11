"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, Dialog, LinkButton, StarRating, Textarea, useToast } from "@/components/ui";
import {
  ApiError,
  deleteReview,
  submitHotelReview,
  updateReview,
  type MyHotelReview,
} from "@/lib/api";
import { formatShortDateUtc } from "@/lib/format";
import { StarRatingInput } from "./StarRatingInput";

const REVIEW_COMMENT_MAX = 1000;

export interface ReservationReviewProps {
  bookingId: string;
  review: MyHotelReview | null;
  onChange: (review: MyHotelReview | null) => void;
}

function errorText(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.status < 500) {
    return err.messages.join(" ") || fallback;
  }
  return fallback;
}

export function ReservationReview({ bookingId, review, onChange }: ReservationReviewProps) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const focusNext = useRef<string | null>(null);

  useEffect(() => {
    if (!focusNext.current) {
      return;
    }
    sectionRef.current?.querySelector<HTMLElement>(focusNext.current)?.focus();
    focusNext.current = null;
  }, [editing, review]);

  const handleDelete = async () => {
    if (!review) {
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteReview(review.id);
      setDeleting(false);
      setConfirmDelete(false);
      focusNext.current = "#review-heading";
      onChange(null);
      toast("Your review was deleted");
    } catch (err) {
      setDeleting(false);
      setDeleteError(errorText(err, "We couldn't delete your review. Please try again."));
    }
  };

  let bodyContent: ReactNode;
  if (!review || editing) {
    let existingReview: MyHotelReview | null = null;
    if (editing) {
      existingReview = review;
    }

    let handleCancel: (() => void) | undefined;
    if (editing) {
      handleCancel = () => {
        focusNext.current = "button[data-edit-review]";
        setEditing(false);
      };
    }

    bodyContent = (
      <ReviewForm
        bookingId={bookingId}
        existing={existingReview}
        onSaved={(saved) => {
          focusNext.current = "#review-heading";
          onChange(saved);
          setEditing(false);
          if (editing) {
            toast("Your review was updated");
          } else {
            toast("Thanks for reviewing your stay");
          }
        }}
        onCancel={handleCancel}
      />
    );
  } else {
    let commentContent: ReactNode;
    if (review.comment) {
      commentContent = <p className="hotel-review-comment">{review.comment}</p>;
    } else {
      commentContent = <p className="hotel-filters-note">No written comment.</p>;
    }

    bodyContent = (
      <div className="hotel-my-review">
        <StarRating
          value={review.rating}
          label={`You rated ${review.rating} out of 5`}
          className="hotel-review-rating"
        />
        {commentContent}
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
    );
  }

  let deleteButtonStatus: "pending" | "idle" = "idle";
  if (deleting) {
    deleteButtonStatus = "pending";
  }

  let replyRemovalNotice = "";
  if (review?.reply) {
    replyRemovalNotice = ", along with the hotel's reply";
  }

  return (
    <section ref={sectionRef} className="hotel-detail-card" aria-labelledby="review-heading">
      <h2 id="review-heading" tabIndex={-1} className="hotel-section-title">
        Your review
      </h2>

      {bodyContent}

      <Dialog
        open={confirmDelete}
        onOpenChange={(open) => {
          if (deleting) {
            return;
          }
          setConfirmDelete(open);
          if (!open) {
            setDeleteError(null);
          }
        }}
        label="Delete review"
        title="Delete your review?"
        lightDismiss={!deleting}
        dismissDisabled={deleting}
        footer={
          <>
            <Button type="button" variant="secondary" size="sm" disabled={deleting} onClick={() => setConfirmDelete(false)}>
              Keep review
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              status={deleteButtonStatus}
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
            {replyRemovalNotice}. You can write a new review afterwards.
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
    if (saving) {
      return;
    }
    const trimmed = comment.trim();
    let nextRatingError: string | undefined;
    if (rating === null) {
      nextRatingError = "Choose a rating from 1 to 5 stars.";
    }
    let nextCommentError: string | undefined;
    if (trimmed.length > REVIEW_COMMENT_MAX) {
      nextCommentError = `Keep your comment to ${REVIEW_COMMENT_MAX} characters.`;
    }
    setRatingError(nextRatingError);
    setCommentError(nextCommentError);
    if (nextRatingError || nextCommentError || rating === null) {
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      let saved: MyHotelReview;
      if (existing) {
        saved = await updateReview(existing.id, { rating, comment: trimmed });
      } else if (trimmed) {
        saved = await submitHotelReview(bookingId, { rating, comment: trimmed });
      } else {
        saved = await submitHotelReview(bookingId, { rating });
      }
      setSaving(false);
      onSaved(saved);
    } catch (err) {
      setSaving(false);
      setFormError(errorText(err, "We couldn't save your review. Please try again."));
    }
  };

  let formLabel = "Write a review";
  let submitLabel = "Post review";
  if (existing) {
    formLabel = "Edit review";
    submitLabel = "Save changes";
  }

  let submitStatus: "pending" | "idle" = "idle";
  if (saving) {
    submitStatus = "pending";
  }

  return (
    <form className="hotel-review-form" onSubmit={handleSubmit} noValidate aria-label={formLabel}>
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
          status={submitStatus}
          pendingLabel="Saving…"
        >
          {submitLabel}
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
