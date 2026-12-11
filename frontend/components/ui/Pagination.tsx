"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { DESIGN_TOKENS } from "@/lib/design-tokens";

export interface PaginationProps {
  page: number;
  totalItems: number;
  pageSize?: number;
  onPageChange: (nextPage: number) => void;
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
  let startItem = 0;
  if (totalItems !== 0) {
    startItem = (safePage - 1) * pageSize + 1;
  }
  const endItem = Math.min(safePage * pageSize, totalItems);
  const pages = getVisiblePages(safePage, totalPages, maxVisiblePages);

  let summaryContent: ReactNode;
  if (totalItems === 0) {
    summaryContent = "No results";
  } else {
    summaryContent = (
      <>
        Showing{" "}
        <strong className="tabular-val">
          {startItem}–{endItem}
        </strong>{" "}
        of <strong className="tabular-val">{totalItems}</strong> results
      </>
    );
  }

  return (
    <nav className={cn("pagination", className)} aria-label={ariaLabel}>
      <span>{summaryContent}</span>

      <div className="pagination-controls">
        <button
          type="button"
          className="page-btn"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
        >
          Prev
        </button>

        {pages.map((p) => {
          let ariaCurrent: "page" | undefined;
          if (p === safePage) {
            ariaCurrent = "page";
          }
          return (
            <button
              key={p}
              type="button"
              className="page-btn"
              aria-current={ariaCurrent}
              onClick={() => onPageChange(p)}
            >
              {p}
            </button>
          );
        })}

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
