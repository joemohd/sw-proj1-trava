"use client";

import { useRouter } from "next/navigation";
import { buildQueryHref, type QueryParams } from "@/lib/query";
import { Pagination } from "./Pagination";

export interface UrlPaginationProps {
  basePath?: string;
  pageParam?: string;
  preservedParams?: QueryParams;
  buildHref?: (nextPage: number) => string;
  page: number;
  totalItems: number;
  pageSize?: number;
  ariaLabel?: string;
  className?: string;
}

export function UrlPagination({
  basePath = "",
  pageParam = "page",
  preservedParams,
  buildHref,
  page,
  totalItems,
  pageSize,
  ariaLabel = "Pagination",
  className,
}: UrlPaginationProps) {
  const router = useRouter();

  const handlePageChange = (nextPage: number) => {
    let href: string;
    if (buildHref) {
      href = buildHref(nextPage);
    } else {
      let pageValue: number | undefined;
      if (nextPage > 1) {
        pageValue = nextPage;
      }
      href = buildQueryHref(basePath, {
        ...preservedParams,
        [pageParam]: pageValue,
      });
    }
    router.push(href);
  };

  return (
    <Pagination
      className={className}
      page={page}
      totalItems={totalItems}
      pageSize={pageSize}
      onPageChange={handlePageChange}
      ariaLabel={ariaLabel}
    />
  );
}
