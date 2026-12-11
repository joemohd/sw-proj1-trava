"use client";

import "@/styles/role-workspace.css";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Button,
  EmptyState,
  KpiDeck,
  Pagination,
  SkeletonBlock,
  StarRating,
  Textarea,
  useToast,
} from "@/components/ui";
import {
  ApiError,
  getMyHotel,
  listHotelReviews,
  replyToHotelReview,
  type HotelReviewItem,
} from "@/lib/api";
import { DESIGN_TOKENS } from "@/lib/design-tokens";
import { formatPersonName, formatShortDate } from "@/lib/format";
import { ErrorPanel, RolePageHeader } from "../shared";

/**
 * Hotel Moderator Guest Reviews & Inline Replies (HTL-24, HTL-26, ACC-12).
 */
export function HotelReviewsView() {
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [averageRating, setAverageRating] = useState(0);
  const [ratingsCount, setRatingsCount] = useState(0);
  const [reviews, setReviews] = useState<HotelReviewItem[]>([]);
  const [total, setTotal] = useState(0);

  // Per-review inline reply state
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyErrors, setReplyErrors] = useState<Record<string, string>>({});
  const [replyingId, setReplyingId] = useState<string | null>(null);

  const loadReviews = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const myHotel = await getMyHotel({ signal });
        const res = await listHotelReviews(
          myHotel.id,
          { page, limit: DESIGN_TOKENS.DEFAULT_PAGE_SIZE },
          { signal },
        );
        if (signal?.aborted) return;
        setAverageRating(res.averageRating ?? 0);
        setRatingsCount(res.ratingsCount ?? res.total);
        setReviews(res.items);
        setTotal(res.total);
        setError(null);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Could not load guest reviews.",
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [page],
  );

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadReviews(controller.signal));
    return () => controller.abort();
  }, [loadReviews]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadReviews();
  };

  const handleSubmitReply = async (e: FormEvent, reviewId: string) => {
    e.preventDefault();
    const text = (replyDrafts[reviewId] ?? "").trim();
    if (!text) {
      setReplyErrors((prev) => ({
        ...prev,
        [reviewId]: "Please enter a reply before submitting.",
      }));
      return;
    }

    setReplyErrors((prev) => {
      const next = { ...prev };
      delete next[reviewId];
      return next;
    });
    setReplyingId(reviewId);
    try {
      await replyToHotelReview(reviewId, text);
      toast("Reply published.");
      setReplyDrafts((prev) => {
        const next = { ...prev };
        delete next[reviewId];
        return next;
      });
      void loadReviews();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not submit reply.");
    } finally {
      setReplyingId(null);
    }
  };

  return (
    <AuthenticatedShell
      allowedRoles={["hotel moderator"]}
      mainLabel="Hotel guest reviews"
    >
      {() => (
        <div className="role-shell">
          <RolePageHeader
            kicker="Hotel Operations · Reviews"
            title="Guest Reviews & Replies"
            subtitle="Read verified guest feedback (newest first) and publish official replies on behalf of your hotel."
          />

          <div className="role-workspace">
            <div className="app-container max-w-4xl role-stack">
              <KpiDeck
                ariaLabel="Hotel review summary"
                items={[
                  {
                    label: "Average Rating",
                    value: loading ? "—" : `${averageRating.toFixed(1)} / 5`,
                    delta: "Verified stays",
                  },
                  {
                    label: "Total Reviews",
                    value: loading ? "—" : ratingsCount.toLocaleString(),
                    delta: "Newest first",
                  },
                ]}
              />

              {loading ? (
                <SkeletonBlock className="role-skeleton-md" />
              ) : error ? (
                <ErrorPanel message={error} onRetry={handleRetry} />
              ) : reviews.length === 0 ? (
                <EmptyState
                  title="No guest reviews yet"
                  description="Reviews left by guests after completed stays will appear here."
                />
              ) : (
                <div className="role-stack">
                  {reviews.map((review, idx) => {
                    const key = review.id ?? `rev-${idx}`;
                    const reviewer = formatPersonName(review.user);
                    return (
                      <article key={key} className="review-card">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <StarRating
                              value={review.rating}
                              label={`Rated ${review.rating} out of 5`}
                            />
                            <strong className="text-sm font-medium text-text-primary">
                              {reviewer}
                            </strong>
                          </div>
                          {review.createdAt && (
                            <span className="role-mini-meta">
                              {formatShortDate(review.createdAt)}
                            </span>
                          )}
                        </div>

                        <p className="m-0 text-sm leading-relaxed text-text-primary">
                          {review.comment}
                        </p>

                        {review.reply ? (
                          <div className="review-reply-box">
                            <div className="flex items-center justify-between gap-2 text-xs text-text-muted">
                              <strong className="font-medium text-accent">
                                Hotel Moderator Reply
                              </strong>
                              <span>{formatShortDate(review.reply.repliedAt)}</span>
                            </div>
                            <p className="m-0 mt-1 text-sm text-text-secondary">
                              {review.reply.text}
                            </p>
                          </div>
                        ) : review.id ? (
                          <form
                            className="role-form-stack border-t border-border-subtle pt-3"
                            noValidate
                            onSubmit={(e) => void handleSubmitReply(e, review.id!)}
                          >
                            <Textarea
                              label="Write an official reply"
                              placeholder="Thank the guest or address their feedback…"
                              rows={2}
                              maxLength={1000}
                              showCounter
                              value={replyDrafts[review.id] ?? ""}
                              error={replyErrors[review.id]}
                              disabled={replyingId === review.id}
                              onChange={(e) => {
                                const val = e.target.value;
                                setReplyDrafts((prev) => ({
                                  ...prev,
                                  [review.id!]: val,
                                }));
                                if (replyErrors[review.id!]) {
                                  setReplyErrors((prev) => {
                                    const next = { ...prev };
                                    delete next[review.id!];
                                    return next;
                                  });
                                }
                              }}
                            />
                            <div>
                              <Button
                                type="submit"
                                variant="primary"
                                size="sm"
                                status={
                                  replyingId === review.id ? "pending" : "idle"
                                }
                                pendingLabel="Publishing…"
                              >
                                Publish reply
                              </Button>
                            </div>
                          </form>
                        ) : null}
                      </article>
                    );
                  })}

                  <Pagination
                    page={page}
                    totalItems={total}
                    onPageChange={setPage}
                    ariaLabel="Reviews pagination"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AuthenticatedShell>
  );
}
