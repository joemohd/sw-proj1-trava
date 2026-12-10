"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { EmptyState, LinkButton, Pagination } from "@/components/ui";
import { ApiError, listHotelReviews, type HotelReviewItem, type HotelReviewsPage } from "@/lib/api";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { formatShortDateUtc } from "@/lib/format";
import { reviewerId, reviewerName } from "@/lib/hotels/booking";
import { HOTEL_PAGE_SIZE } from "@/lib/hotels/search-params";
import { loginWithNext } from "@/lib/routes";
import { formatRating } from "./HotelResultCard";
import { ReportReviewDialog } from "./ReportReviewDialog";

export interface HotelReviewsProps {
  hotelId: string;
  /** First page rendered on the server; null if it failed to load. */
  initialPage: HotelReviewsPage | null;
  averageRating: number;
}

/**
 * Guest reviews, newest first, 10 per page (HTL-24, GEN-05), with the hotel's
 * reply (HTL-26) and a Report action (GEN-09, ACC-10).
 */
export function HotelReviews({ hotelId, initialPage, averageRating }: HotelReviewsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const user = useCachedAuthUser();
  const [data, setData] = useState<HotelReviewsPage | null>(initialPage);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialPage ? null : "Reviews couldn't be loaded.");
  const [reporting, setReporting] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const currentPath = () => {
    const query = searchParams.toString();
    return `${pathname}${query ? `?${query}` : ""}#reviews`;
  };

  const loadPage = async (page: number) => {
    setLoading(true);
    setError(null);
    try {
      setData(await listHotelReviews(hotelId, { page, limit: HOTEL_PAGE_SIZE }));
      document.getElementById("reviews")?.scrollIntoView({ block: "start" });
    } catch (err) {
      setError(err instanceof ApiError ? err.messages[0] ?? "Reviews couldn't be loaded." : "Reviews couldn't be loaded.");
    } finally {
      setLoading(false);
    }
  };

  const handleReport = (review: HotelReviewItem) => {
    if (!review.id) return;
    if (!user) {
      router.push(loginWithNext(currentPath()));
      return;
    }
    setReporting(review.id);
    setReportOpen(true);
  };

  const total = data?.total ?? 0;
  const rating = formatRating(data?.averageRating ?? averageRating);

  return (
    <section className="hotel-reviews" id="reviews" aria-labelledby="hotel-reviews-heading" aria-busy={loading}>
      <div className="hotel-reviews-head">
        <h2 id="hotel-reviews-heading" className="hotel-section-title">
          Guest reviews
        </h2>
        <p className="hotel-reviews-summary">
          {rating ? (
            <>
              <span className="hotel-reviews-score">{rating}</span>
              <span className="hotel-rating-scale">
                {" "}
                / 5{total > 0 && ` · ${total} ${total === 1 ? "review" : "reviews"}`}
              </span>
            </>
          ) : (
            <span className="hotel-rating-scale">No ratings yet</span>
          )}
        </p>
      </div>

      {error ? (
        <div className="hotel-error-panel" role="alert">
          <p className="hotel-error-copy">{error}</p>
          <LinkButton onClick={() => loadPage(data?.page ?? 1)}>Try again</LinkButton>
        </div>
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          className="hotel-results-empty"
          title="No reviews yet"
          description="Guests can review this hotel after their stay."
        />
      ) : (
        <>
          <ol className="hotel-review-list">
            {data.items.map((review, index) => (
              <li key={review.id ?? index} className="hotel-review">
                <div className="hotel-review-meta">
                  <span className="hotel-review-rating" aria-label={`Rated ${review.rating} out of 5`}>
                    <span aria-hidden="true">{"★".repeat(review.rating)}</span>
                    <span aria-hidden="true" className="hotel-stars-empty">
                      {"★".repeat(Math.max(0, 5 - review.rating))}
                    </span>
                  </span>
                  <span className="hotel-review-author">{reviewerName(review.user)}</span>
                  {review.createdAt && (
                    <time className="hotel-review-date" dateTime={review.createdAt}>
                      {formatShortDateUtc(review.createdAt)}
                    </time>
                  )}
                </div>
                {review.comment && <p className="hotel-review-comment">{review.comment}</p>}
                {review.reply && (
                  <div className="hotel-review-reply">
                    <p className="hotel-review-reply-label">Response from the hotel</p>
                    <p className="hotel-review-reply-text">{review.reply.text}</p>
                  </div>
                )}
                {/* No reporting your own review (GEN-09 targets other people's content). */}
                {review.id && !(user && reviewerId(review.user) === user.id) && (
                  <LinkButton tone="quiet" className="hotel-review-report" onClick={() => handleReport(review)}>
                    Report
                  </LinkButton>
                )}
              </li>
            ))}
          </ol>
          {total > HOTEL_PAGE_SIZE && (
            <div className="hotel-pagination">
              <Pagination
                page={data.page}
                totalItems={total}
                pageSize={HOTEL_PAGE_SIZE}
                onPageChange={loadPage}
                ariaLabel="Review pages"
              />
            </div>
          )}
        </>
      )}

      {/* Stays mounted once opened: the dialog must close, not unmount, to return focus (GEN-16). */}
      {reporting && (
        <ReportReviewDialog
          key={reporting}
          open={reportOpen}
          onOpenChange={setReportOpen}
          reviewId={reporting}
          currentPath={currentPath()}
        />
      )}
    </section>
  );
}
