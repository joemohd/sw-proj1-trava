"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { EmptyState, LinkButton, Pagination, StarRating } from "@/components/ui";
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
  initialPage: HotelReviewsPage | null;
  averageRating: number;
}

export function HotelReviews({ hotelId, initialPage, averageRating }: HotelReviewsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const user = useCachedAuthUser();
  const [data, setData] = useState<HotelReviewsPage | null>(initialPage);
  const [loading, setLoading] = useState(false);
  let initialError: string | null = "Reviews couldn't be loaded.";
  if (initialPage) {
    initialError = null;
  }
  const [error, setError] = useState<string | null>(initialError);
  const [reporting, setReporting] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const currentPath = () => {
    const query = searchParams.toString();
    let querySuffix = "";
    if (query) {
      querySuffix = `?${query}`;
    }
    return `${pathname}${querySuffix}#reviews`;
  };

  const loadPage = async (page: number) => {
    setLoading(true);
    setError(null);
    try {
      setData(await listHotelReviews(hotelId, { page, limit: HOTEL_PAGE_SIZE }));
      document.getElementById("reviews")?.scrollIntoView({ block: "start" });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.messages[0] ?? "Reviews couldn't be loaded.");
      } else {
        setError("Reviews couldn't be loaded.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleReport = (review: HotelReviewItem) => {
    if (!review.id) {
      return;
    }
    if (!user) {
      router.push(loginWithNext(currentPath()));
      return;
    }
    setReporting(review.id);
    setReportOpen(true);
  };

  const total = data?.total ?? 0;
  let rating: string | null = null;
  if (total > 0) {
    rating = formatRating(data?.averageRating ?? averageRating);
  }
  let reviewWord = "reviews";
  if (total === 1) {
    reviewWord = "review";
  }
  let summaryContent: ReactNode = <span className="hotel-rating-scale">No ratings yet</span>;
  if (rating) {
    summaryContent = (
      <>
        <span className="hotel-reviews-score">{rating}</span>
        <span className="hotel-rating-scale">
          {" "}
          / 5{total > 0 && ` · ${total} ${reviewWord}`}
        </span>
      </>
    );
  }

  let reviewsBody: ReactNode;
  if (error) {
    reviewsBody = (
      <div className="hotel-error-panel" role="alert">
        <p className="hotel-error-copy">{error}</p>
        <LinkButton onClick={() => loadPage(data?.page ?? 1)}>Try again</LinkButton>
      </div>
    );
  } else if (!data || data.items.length === 0) {
    reviewsBody = (
      <EmptyState
        className="hotel-results-empty"
        title="No reviews yet"
        description="Guests can review this hotel after their stay."
      />
    );
  } else {
    reviewsBody = (
      <>
        <ol className="hotel-review-list">
          {data.items.map((review, index) => (
            <li key={review.id ?? index} className="hotel-review">
              <div className="hotel-review-meta">
                <StarRating
                  value={review.rating}
                  label={`Rated ${review.rating} out of 5`}
                  className="hotel-review-rating"
                />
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
              {review.id && !(user && reviewerId(review.user) === user.id) && (
                <LinkButton tone="quiet" className="hotel-review-report" aria-label={`Report review by ${reviewerName(review.user)}`} onClick={() => handleReport(review)}>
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
    );
  }

  return (
    <section className="hotel-reviews" id="reviews" aria-labelledby="hotel-reviews-heading" aria-busy={loading}>
      <div className="hotel-reviews-head">
        <h2 id="hotel-reviews-heading" className="hotel-section-title">
          Guest reviews
        </h2>
        <p className="hotel-reviews-summary">{summaryContent}</p>
      </div>

      {reviewsBody}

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
