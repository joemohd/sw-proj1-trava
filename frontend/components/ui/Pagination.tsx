"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { DESIGN_TOKENS } from "@/lib/design-tokens";
import { plural } from "@/lib/format";

export interface PaginationProps {
  page: number;
  totalItems: number;
  pageSize?: number;
  onPageChange?: (nextPage: number) => void;
  buildHref?: (nextPage: number) => string;
  maxVisiblePages?: number;
  ariaLabel?: string;
  className?: string;
}

type PageToken = number | "ellipsis-start" | "ellipsis-end";

function getPageTokens(
  current: number,
  total: number,
  maxVisible: number,
): PageToken[] {
  if (total <= maxVisible) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const half = Math.floor(maxVisible / 2);
  let start = Math.max(1, current - half);
  const end = Math.min(total, start + maxVisible - 1);
  start = Math.max(1, end - maxVisible + 1);

  const tokens: PageToken[] = [];
  if (start > 1) {
    tokens.push(1);
    if (start > 2) {
      tokens.push("ellipsis-start");
    }
  }
  for (let p = start; p <= end; p += 1) {
    tokens.push(p);
  }
  if (end < total) {
    if (end < total - 1) {
      tokens.push("ellipsis-end");
    }
    tokens.push(total);
  }
  return tokens;
}

export function Pagination({
  page,
  totalItems,
  pageSize = DESIGN_TOKENS.DEFAULT_PAGE_SIZE,
  onPageChange,
  buildHref,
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
  const tokens = getPageTokens(safePage, totalPages, maxVisiblePages);

  let summaryContent: ReactNode;
  if (totalItems === 0) {
    summaryContent = "No results";
  } else {
    let unit = "results";
    if (totalItems === 1) {
      unit = "result";
    }
    summaryContent = (
      <>
        Showing{" "}
        <strong className="tabular-val">
          {startItem}–{endItem}
        </strong>{" "}
        of <strong className="tabular-val">{totalItems}</strong> {unit}
      </>
    );
  }

  const renderControl = (
    key: string,
    targetPage: number,
    label: ReactNode,
    disabled: boolean,
    isCurrent: boolean,
  ) => {
    let ariaCurrent: "page" | undefined;
    if (isCurrent) {
      ariaCurrent = "page";
    }
    if (buildHref && !disabled && !isCurrent) {
      return (
        <Link key={key} href={buildHref(targetPage)} className="page-btn">
          {label}
        </Link>
      );
    }
    return (
      <button
        key={key}
        type="button"
        className="page-btn"
        disabled={disabled}
        aria-current={ariaCurrent}
        onClick={() => {
          if (!disabled && !isCurrent) {
            onPageChange?.(targetPage);
          }
        }}
      >
        {label}
      </button>
    );
  };

  return (
    <nav className={cn("pagination", className)} aria-label={ariaLabel}>
      <span aria-label={plural(totalItems, "result", "results")}>
        {summaryContent}
      </span>

      <div className="pagination-controls">
        {renderControl("prev", safePage - 1, "Prev", safePage <= 1, false)}

        {tokens.map((token) => {
          if (typeof token !== "number") {
            return (
              <span key={token} className="page-ellipsis" aria-hidden="true">
                …
              </span>
            );
          }
          return renderControl(
            String(token),
            token,
            token,
            false,
            token === safePage,
          );
        })}

        {renderControl(
          "next",
          safePage + 1,
          "Next",
          safePage >= totalPages,
          false,
        )}
      </div>
    </nav>
  );
}
