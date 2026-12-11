import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  align?: "start" | "numeric" | "actions";
  /** Renders the cell as `<th scope="row">` (monospace primary identifier). */
  isRowHeader?: boolean;
  /** Applies `tabular-nums` alignment on non-numeric columns (e.g. UTC dates). */
  tabular?: boolean;
  render: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T, index: number) => string;
  ariaLabel: string;
  /** Optional empty state rendered when `rows` is empty. */
  emptyState?: ReactNode;
  className?: string;
  stackOnMobile?: boolean;
}

/**
 * Accessible, keyboard-scrollable tabular data view (`.table-wrapper` + `.data-table`)
 * with semantic row/column headers and `tabular-nums` alignment.
 */
export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  ariaLabel,
  emptyState,
  className,
  stackOnMobile = false,
}: DataTableProps<T>) {
  if (rows.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  const alignClass = (align?: "start" | "numeric" | "actions") => {
    if (align === "numeric") return "is-numeric";
    if (align === "actions") return "is-actions";
    return undefined;
  };

  return (
    <div
      className={cn("table-wrapper", stackOnMobile && "table-wrapper-stacked", className)}
      tabIndex={0}
      role="region"
      aria-label={ariaLabel}
    >
      <table className="data-table" role="table">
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
