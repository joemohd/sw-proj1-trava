"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  align?: "start" | "numeric" | "actions";
  isRowHeader?: boolean;
  tabular?: boolean;
  render: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T, index: number) => string;
  ariaLabel: string;
  emptyState?: ReactNode;
  className?: string;
  stackOnMobile?: boolean;
}

export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  ariaLabel,
  emptyState,
  className,
  stackOnMobile = false,
}: DataTableProps<T>) {
  const observerRef = useRef<ResizeObserver | null>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const observeTable = useCallback((wrapper: HTMLDivElement | null) => {
    observerRef.current?.disconnect();
    if (!wrapper || !wrapper.firstElementChild) {
      return;
    }
    const measure = () => setIsOverflowing(wrapper.scrollWidth > wrapper.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(wrapper);
    observer.observe(wrapper.firstElementChild);
    observerRef.current = observer;
  }, []);

  let tabIndex: number | undefined;
  if (isOverflowing) {
    tabIndex = 0;
  }

  if (rows.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  const alignClass = (align?: "start" | "numeric" | "actions") => {
    if (align === "numeric") {
      return "is-numeric";
    }
    if (align === "actions") {
      return "is-actions";
    }
    return undefined;
  };

  return (
    <div
      className={cn("table-wrapper", stackOnMobile && "table-wrapper-stacked", className)}
      ref={observeTable}
      tabIndex={tabIndex}
      role="region"
      aria-label={ariaLabel}
    >
      <table className="data-table" role="table">
        <caption className="visually-hidden">{ariaLabel}</caption>
        <thead role="rowgroup">
          <tr role="row">
            {columns.map((col) => (
              <th key={col.key} scope="col" role="columnheader" className={alignClass(col.align)}>
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row, index) => (
            <tr key={getRowKey(row, index)} role="row">
              {columns.map((col) => {
                const cellClass = cn(
                  alignClass(col.align),
                  col.tabular && "tabular-val",
                );
                if (col.isRowHeader) {
                  return (
                    <th key={col.key} scope="row" role="rowheader" className={cellClass}>
                      {stackOnMobile && (
                        <span className="table-mobile-label" aria-hidden="true">{col.header}</span>
                      )}
                      {col.render(row)}
                    </th>
                  );
                }
                return (
                  <td key={col.key} role="cell" className={cellClass}>
                    {stackOnMobile && (
                      <span className="table-mobile-label" aria-hidden="true">{col.header}</span>
                    )}
                    {col.render(row)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
