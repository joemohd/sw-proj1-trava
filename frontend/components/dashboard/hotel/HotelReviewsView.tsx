"use client";

import "@/styles/role-workspace.css";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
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
  type MyHotelProfile,
} from "@/lib/api";
import { DESIGN_TOKENS } from "@/lib/design-tokens";
import { formatPersonName, formatShortDate } from "@/lib/format";
import {
  ErrorPanel,
  ProviderDeactivatedBanner,
  RolePageHeader,
  readUrlQueryParams,
  syncUrlQueryParams,
} from "../shared";

export function HotelReviewsView() {
  const { toast } = useToast();
  const [hotel, setHotel] = useState<MyHotelProfile | null>(null);
  const [page, setPage] = useState(1);
  const [hydrated, setHydrated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [averageRating, setAverageRating] = useState(0);
  const [ratingsCount, setRatingsCount] = useState(0);
  const [reviews, setReviews] = useState<HotelReviewItem[]>([]);
  const [total, setTotal] = useState(0);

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
        if (signal?.aborted) {
          return;
        }
        setHotel(myHotel);
        setAverageRating(res.averageRating ?? 0);
        setRatingsCount(res.ratingsCount ?? res.total);
        setReviews(res.items);
        setTotal(res.total);
        setError(null);
      } catch (err) {
        if (signal?.aborted) {
          return;
        }
        let message = "Could not load guest reviews.";
        if (err instanceof ApiError) {
          message = err.message;
        }
        setError(message);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setUpdating(false);
        }
      }
    },
    [page],
  );

  useEffect(() => {
    const params = readUrlQueryParams();
    const requested = Number(params.get("page"));
    void Promise.resolve().then(() => {
      if (Number.isSafeInteger(requested) && requested > 0) {
        setPage(requested);
      }
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (hydrated) {
      syncUrlQueryParams({ page });
    }
  }, [hydrated, page]);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    const controller = new AbortController();
    void Promise.resolve().then(() => loadReviews(controller.signal));
    return () => controller.abort();
  }, [hydrated, loadReviews]);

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
      toast("Reply published");
      setReplyDrafts((prev) => {
        const next = { ...prev };
        delete next[reviewId];
        return next;
      });
      void loadReviews();
    } catch (err) {
      let message = "Could not submit reply.";
      if (err instanceof ApiError) {
        message = err.message;
      }
      setReplyErrors((prev) => ({
        ...prev,
        [reviewId]: message,
      }));
    } finally {
      setReplyingId(null);
    }
  };

  return (
    <AuthenticatedShell
      allowedRoles={["hotel moderator"]}
      mainLabel="Hotel guest reviews"
    >
      {() => {
        let averageRatingDisplay = `${averageRating.toFixed(1)} / 5`;
        if (loading) {
          averageRatingDisplay = "—";
        }

        let totalReviewsDisplay = ratingsCount.toLocaleString();
        if (loading) {
          totalReviewsDisplay = "—";
        }

        let bodyContent: ReactNode;
        if (loading) {
          bodyContent = <SkeletonBlock className="role-skeleton-md" />;
        } else if (error) {
          bodyContent = <ErrorPanel message={error} onRetry={handleRetry} />;
        } else if (reviews.length === 0) {
          bodyContent = (
            <EmptyState
              title="No guest reviews yet"
              description="Reviews left by guests after completed stays will appear here."
            />
          );
        } else {
          bodyContent = (
            <div className="role-stack">
              {reviews.map((review, idx) => {
                const key = review.id ?? `rev-${idx}`;
                const reviewer = formatPersonName(review.user);

                let replySection: ReactNode = null;
                if (review.reply) {
                  replySection = (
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
                  );
                } else if (review.id) {
                  const reviewId = review.id;
                  let replyButtonStatus: "pending" | "idle" = "idle";
                  if (replyingId === reviewId) {
                    replyButtonStatus = "pending";
                  }
                  replySection = (
                    <details className="review-reply-box">
                      <summary className="role-reply-summary">Reply<span className="sr-only"> to {reviewer}</span></summary>
                      <form
                        className="role-form-stack border-t border-border-subtle pt-3"
                        noValidate
                        onSubmit={(e) => void handleSubmitReply(e, reviewId)}
                      >
                        <Textarea
                          label="Write an official reply"
                          placeholder="Thank the guest or address their feedback…"
                          rows={2}
                          maxLength={1000}
                          showCounter
                          value={replyDrafts[reviewId] ?? ""}
                          error={replyErrors[reviewId]}
                          disabled={replyingId === reviewId}
                          onChange={(e) => {
                            const val = e.target.value;
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [reviewId]: val,
                            }));
                            if (replyErrors[reviewId]) {
                              setReplyErrors((prev) => {
                                const next = { ...prev };
                                delete next[reviewId];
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
                            status={replyButtonStatus}
                            pendingLabel="Publishing…"
                          >
                            Publish reply
                          </Button>
                        </div>
                      </form>
                    </details>
                  );
                }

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

                    {review.comment && (
                      <p className="m-0 text-sm leading-relaxed text-text-primary">{review.comment}</p>
                    )}
                    {!review.comment && <p className="m-0 text-sm text-text-muted">No written comment.</p>}

                    {replySection}
                  </article>
                );
              })}

              <Pagination
                page={page}
                totalItems={total}
                onPageChange={(nextPage) => {
                  setUpdating(true);
                  setPage(nextPage);
                }}
                ariaLabel="Reviews pagination"
              />
            </div>
          );
        }

        let deactivatedBanner: ReactNode = null;
        if (hotel?.status === "deactivated") {
          deactivatedBanner = (
            <ProviderDeactivatedBanner
              provider="hotel"
              providerName={hotel.name}
            />
          );
        }

        return (
          <div className="role-shell">
            <RolePageHeader
              kicker="Hotel Operations · Reviews"
              title="Guest Reviews & Replies"
              subtitle="Read verified guest feedback (newest first) and publish official replies on behalf of your hotel."
              banner={deactivatedBanner}
            />

            <div className="role-workspace">
              <div className="app-container max-w-4xl role-stack">
                <KpiDeck
                  ariaLabel="Hotel review summary"
                  items={[
                    {
                      label: "Average Rating",
                      value: averageRatingDisplay,
                      delta: "Verified stays",
                    },
                    {
                      label: "Total Reviews",
                      value: totalReviewsDisplay,
                      delta: "Newest first",
                    },
                  ]}
                />

                {updating && <p role="status" className="role-updating-indicator">Updating…</p>}
                <div aria-busy={updating} className={cn(updating && "role-table-updating")}>
                  {bodyContent}
                </div>
              </div>
            </div>
          </div>
        );
      }}
    </AuthenticatedShell>
  );
}
