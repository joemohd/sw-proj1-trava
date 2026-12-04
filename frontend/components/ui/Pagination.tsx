"use client";

import { cn } from "@/lib/cn";
import { DESIGN_TOKENS } from "@/lib/design-tokens";

export interface PaginationProps {
  /** 1-indexed current page. */
  page: number;
  totalItems: number;
  /** Defaults to 10 items per page (GEN-05). */
  pageSize?: number;
  onPageChange: (nextPage: number) => void;
  /** Maximum numeric page buttons shown before collapsing around the active page. */
  maxVisiblePages?: number;
  ariaLabel?: string;
  className?: string;
}

function getVisiblePages(current: number, total: number, maxVisible: number): number[] {
  if (total <= maxVisible) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const half = Math.floor(maxVisible / 2);
  let start = Math.max(1, current - half);
  const end = Math.min(total, start + maxVisible - 1);
  start = Math.max(1, end - maxVisible + 1);
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

/**
 * Results pagination defaulting to 10 items/page (`GEN-05`) with explicit tabular range summary.
 */
export function Pagination({
  page,
  totalItems,
  pageSize = DESIGN_TOKENS.DEFAULT_PAGE_SIZE,
  onPageChange,
  maxVisiblePages = 5,
  ariaLabel = "Results pagination",
  className,
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startItem = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endItem = Math.min(safePage * pageSize, totalItems);
  const pages = getVisiblePages(safePage, totalPages, maxVisiblePages);

  return (
    <nav className={cn("pagination", className)} aria-label={ariaLabel}>
      <span>
        {totalItems === 0 ? (
          "No results"
        ) : (
          <>
            Showing{" "}
            <strong className="tabular-val">
              {startItem}–{endItem}
            </strong>{" "}
            of <strong className="tabular-val">{totalItems}</strong> results
          </>
        )}
      </span>

      <div className="pagination-controls">
        <button
          type="button"
          className="page-btn"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
        >
          Prev
        </button>

        {pages.map((p) => (
          <button
            key={p}
            type="button"
            className="page-btn"
            aria-current={p === safePage ? "page" : undefined}
            onClick={() => onPageChange(p)}
          >
            {p}
          </button>
        ))}

        <button
          type="button"
          className="page-btn"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
        >
          Next
        </button>
      </div>
    </nav>
  );
}
